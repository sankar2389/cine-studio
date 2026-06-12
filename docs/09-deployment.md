# 09 — Deployment

What it takes to put Cine Studio on a server.

## What's production-ready today

- ✅ Stateless API process (Postgres + Redis hold all state)
- ✅ Docker-compose for PG + Redis + MinIO
- ✅ Migrations via `prisma migrate deploy`
- ✅ JWT auth with rotation
- ✅ Helmet + CORS + throttling + bcrypt
- ✅ Swagger generation

## What's NOT production-ready

- ❌ **Worker runs in-process with the API**. Long ffmpeg runs can steal HTTP latency. Split before any meaningful traffic.
- ❌ **API keys live in `.env`** — single-tenant. Multi-tenancy needs per-org encrypted key vault.
- ❌ **MinIO bucket is public-read** — fine for dev, NOT fine for proprietary screenplays. Switch to presigned URLs.
- ❌ **No CSRF protection** — fine because we use Bearer tokens (not cookies), but worth double-checking if you add cookie-based sessions.
- ❌ **No rate limiting per user** — global 100/min is too loose; per-user 30/min on `/generate*` endpoints would prevent one user burning the AI budget.
- ❌ **No structured logging** — `Logger` from NestJS prints text. Wire `pino` or `winston` with JSON output for log aggregation.
- ❌ **No metrics endpoint** — add Prometheus `/metrics` for queue depth, generation latencies, AI provider error rates.
- ❌ **No health probe details** — `/health` returns 200 always. Add separate `/health/live` and `/health/ready` that probe Postgres + Redis + MinIO connectivity.
- ❌ **No CI/CD** — repo is dev-machine only. Add a GitHub Actions workflow.

The list isn't blocking — you can deploy as-is for a small team. It's the punch list before scaling beyond ~10 concurrent users.

## Recommended topology

```
                          ┌──────────────────┐
                          │  Cloudflare /    │
                          │  AWS CloudFront  │
                          └────────┬─────────┘
                                   │
                ┌──────────────────┴──────────────────┐
                ▼                                     ▼
       ┌─────────────────┐                   ┌────────────────┐
       │ Vercel          │                   │ Your VPS /     │
       │ (apps/web)      │                   │ Render /       │
       │ Next.js + PWA   │                   │ Fly / EC2      │
       │ ENV:            │                   │                │
       │ NEXT_PUBLIC_    │                   │ ┌────────────┐ │
       │ API_URL=https://│  HTTPS POST/GET   │ │ API pod    │ │
       │ api.example.com│ ────────────────►  │ │ apps/api   │ │
       └─────────────────┘                   │ │ NestJS     │ │
                                             │ │ (no worker)│ │
                                             │ └─────┬──────┘ │
                                             │       │ Redis  │
                                             │       ▼        │
                                             │ ┌────────────┐ │
                                             │ │ Worker pod │ │
                                             │ │ Same code, │ │
                                             │ │ ai-worker  │ │
                                             │ │ module only│ │
                                             │ └────────────┘ │
                                             │                │
                                             │ ┌────────────┐ │
                                             │ │ Postgres   │ │
                                             │ │ Redis      │ │
                                             │ │ MinIO/S3   │ │
                                             │ └────────────┘ │
                                             └────────────────┘
```

- **Web** on Vercel — cheap, fast, free for low traffic, automatic CDN. Set `NEXT_PUBLIC_API_URL`.
- **API + worker** on a Docker host (Render, Fly, Railway, or your own VPS). Worker is a separate process from API.
- **Postgres** — managed (Neon, Supabase, RDS, DigitalOcean) once you have meaningful data. Self-host only if you have ops appetite.
- **Redis** — managed (Upstash, Redis Cloud) or self-host. Tiny instance is fine for the queue.
- **Storage** — switch from MinIO to S3 (or DO Spaces, R2). The MinIO client is S3-compatible so it's a config change, not a code change.
- **AI providers** — keep using direct provider APIs; no proxying needed.

## Splitting the worker process

The biggest pre-prod change. Steps:

### 1. Create `apps/worker/`

```
apps/worker/
  project.json
  src/
    main.ts          Bootstrap only AppWorkerModule
    app/
      app.module.ts  Imports ConfigModule + DatabaseModule + BullModule + MediaModule + AIModule + AIWorkerModule
  webpack.config.js
  tsconfig.app.json
  tsconfig.json
```

### 2. `app.module.ts`

```ts
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, storageConfig, aiConfig],
    }),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST,
        port: +process.env.REDIS_PORT,
      },
    }),
    DatabaseModule,
    MediaModule,
    AIModule,
    AIWorkerModule,
  ],
})
export class AppWorkerModule {}
```

No `RouterModule`, no controllers, no HTTP server. Just `NestFactory.createApplicationContext(AppWorkerModule)` in `main.ts`.

### 3. Remove the worker module from `apps/api`

In `apps/api/src/router/router.module.ts`, the `AIWorkerModule` is currently imported so the API can enqueue jobs. Two options:

- **A) Keep enqueueing from API** — API needs `BullModule.registerQueue({ name: AI_QUEUE })` to access the queue but NOT the processors. Create a slim `AIQueueModule` that registers only the queue + `AIJobService`, no processors. Worker imports the full `AIWorkerModule` with processors.
- **B) Move all enqueueing to the worker** — API only does HTTP; worker subscribes via Redis pub/sub or DB polling. More moving parts but cleaner separation.

Recommend (A).

### 4. Dockerfile per app

```dockerfile
# Dockerfile.api
FROM node:20-alpine AS base
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN yarn nx build api --prod
RUN yarn nx build worker --prod
CMD ["node", "dist/apps/api/main.js"]
```

```dockerfile
# Dockerfile.worker
# same as above, except:
CMD ["node", "dist/apps/worker/main.js"]
```

Or share a single image and toggle via `CMD`:

```dockerfile
FROM ... AS runtime
COPY --from=builder /app/dist /app/dist
ENV PROC=api
CMD ["sh", "-c", "node dist/apps/${PROC}/main.js"]
```

Then deploy two containers with `PROC=api` and `PROC=worker`.

## Environment variables for production

```bash
# App
APP_PORT=4000
NODE_ENV=production
CORS_ORIGIN=https://app.cinestudio.io

# Database (managed Postgres)
DATABASE_URL=postgresql://cine:HOTSAUCE@db.example.com:5432/cinestudio?schema=public&sslmode=require

# Redis (managed)
REDIS_HOST=redis.example.com
REDIS_PORT=6379
REDIS_PASSWORD=...
REDIS_TLS=true        # if your provider needs it; add to BullModule.forRoot

# Auth
JWT_SECRET=<openssl rand -hex 64>
JWT_REFRESH_SECRET=<openssl rand -hex 64>
JWT_EXPIRES_IN=15m              # short-lived in prod
JWT_REFRESH_EXPIRES_IN=30d
BCRYPT_ROUNDS=12                # 10 is fine in dev, 12 in prod

# Storage (S3 or DO Spaces or R2)
S3_ENDPOINT=https://s3.us-east-1.amazonaws.com
S3_REGION=us-east-1
S3_ACCESS_KEY=AKIA...
S3_SECRET_KEY=...
S3_BUCKET=cine-studio-prod
S3_FORCE_PATH_STYLE=false       # true for MinIO/Spaces, false for AWS S3

# AI keys (per provider you actually pay for)
ANTHROPIC_API_KEY=
FAL_KEY=
RUNWAY_API_KEY=
# etc.

DEFAULT_LLM_PROVIDER=anthropic
DEFAULT_IMAGE_PROVIDER=fal
DEFAULT_VIDEO_PROVIDER=fal
```

## Migrations on deploy

The recommended pattern is an init container that runs `yarn db:migrate:prod` before the API/worker start.

```yaml
# docker-compose.prod.yml fragment
services:
  migrate:
    image: cine-studio-api:latest
    env_file: .env.prod
    command: yarn db:migrate:prod
    depends_on:
      postgres:
        condition: service_healthy

  api:
    image: cine-studio-api:latest
    env_file: .env.prod
    command: node dist/apps/api/main.js
    depends_on:
      migrate:
        condition: service_completed_successfully
```

Use the same pattern on Render/Fly/etc — they support init containers / release commands.

## Seeding in prod

**Don't** run `yarn db:seed` in prod — it creates demo users and demo passwords. Replace with a one-time admin bootstrap:

```ts
// apps/api/src/prisma/seed-prod.ts
const admin = await prisma.user.create({
  data: {
    email: process.env.BOOTSTRAP_ADMIN_EMAIL!,
    name: process.env.BOOTSTRAP_ADMIN_NAME!,
    passwordHash: await bcrypt.hash(process.env.BOOTSTRAP_ADMIN_PASSWORD!, 12),
    role: UserRole.OWNER,
  },
});
```

Run once manually, then delete the env vars.

## MinIO → S3 migration

The `MediaService` uses `minio` package which speaks the S3 API. Switching is a config change:

```ts
// configs/storage.config.ts — no code change
// .env
S3_ENDPOINT=https://s3.amazonaws.com
S3_REGION=us-east-1
S3_ACCESS_KEY=AKIA...
S3_SECRET_KEY=...
S3_BUCKET=cine-studio-prod
S3_FORCE_PATH_STYLE=false
```

Two cleanups in `media.service.ts`:

1. Replace the public-read bucket policy with **presigned GET URLs**:
   ```ts
   async presignedGetUrl(s3Key: string, expirySec = 3600) {
     return this.client.presignedGetObject(this.bucket, s3Key, expirySec);
   }
   ```
   Then in `MediaAsset.url`, store only `s3Key` and generate presigned URLs at request time.
2. Use **presigned PUT URLs** for client-direct uploads (skip routing the bytes through the API):
   ```ts
   async presignedUploadUrl(filename: string, mimeType: string) {
     const key = `uploads/${Date.now()}-${randomBytes(4).toString('hex')}-${filename}`;
     const url = await this.client.presignedPutObject(this.bucket, key, 3600);
     return { uploadUrl: url, key, finalUrl: `${this.publicBase}/${key}` };
   }
   ```

## Observability

### Logs

`Logger` from NestJS is enough for dev. For prod, replace with `pino`:

```ts
import { Logger as NestLogger } from "nestjs-pino";
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(NestLogger));
```

Set `pino-http` to emit JSON, ship to your log aggregator (Datadog, Better Stack, CloudWatch).

### Metrics

Add `prom-client`:

```ts
import { Counter, Histogram, register } from 'prom-client';

const aiGenerationDuration = new Histogram({
  name: 'cine_ai_generation_duration_seconds',
  help: 'Provider end-to-end generation time',
  labelNames: ['provider', 'kind', 'status'],
  buckets: [1, 5, 10, 30, 60, 120, 300],
});

// In the storyboard processor:
const t = Date.now();
const result = await provider.generateImage(...);
aiGenerationDuration.observe({ provider: provider.key, kind: 'image', status: result.status }, (Date.now() - t) / 1000);
```

Expose `GET /metrics` (gate behind admin auth or restrict to internal network).

### Tracing

OpenTelemetry SDK + auto-instrumentation gives you Prisma/HTTP/Bull traces with zero code change. Worth it once you start debugging "where did the 30s go in this generation". Out of scope for the scaffold but a one-evening add.

## CI/CD (suggested)

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env: { POSTGRES_USER: test, POSTGRES_PASSWORD: test, POSTGRES_DB: test }
        ports: ["5432:5432"]
      redis:
        image: redis:7-alpine
        ports: ["6379:6379"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "yarn" }
      - run: yarn install --frozen-lockfile
      - run: yarn db:generate
      - run: DATABASE_URL=postgresql://test:test@localhost:5432/test yarn db:migrate:prod
      - run: yarn lint
      - run: yarn test
      - run: yarn build
```

For deploy: add a `deploy` job gated on `main` branch that builds the Docker image, pushes to your registry, and triggers Render/Fly/Railway via their CLI.

## Backups

| Datastore | What to back up          | How                                                                                                   |
| --------- | ------------------------ | ----------------------------------------------------------------------------------------------------- | ---- | -------- |
| Postgres  | Daily snapshots          | Managed providers handle this. If self-hosting: `pg_dump                                              | gzip | s3` cron |
| MinIO/S3  | Versioning on the bucket | S3 supports object versioning natively — enable it. For MinIO, set up replication to a remote bucket. |
| Redis     | Don't bother             | Ephemeral by design. Job loss on Redis restart is acceptable.                                         |

## Security punch list

- [ ] Rotate `JWT_SECRET` and `JWT_REFRESH_SECRET` every 90 days (existing tokens invalidate — acceptable)
- [ ] Replace MinIO public-read with presigned URLs
- [ ] Add per-user rate limit on `/generate*` endpoints (`@Throttle({ default: { limit: 10, ttl: 60000 } })`)
- [ ] Add `X-Frame-Options: DENY` (already via Helmet)
- [ ] Add CSP header from Next.js: `Content-Security-Policy: default-src 'self'; img-src 'self' https://your-s3-bucket.s3.amazonaws.com; ...`
- [ ] Disable Swagger in prod (`if (env !== 'production') SwaggerModule.setup(...)`)
- [ ] Audit `AIJob` rows for PII before logging `inputJson` to your aggregator
- [ ] Sign refresh tokens to prevent tampering (currently random bytes, hashed — fine but consider HMAC)
- [ ] Add CAPTCHA or rate limit on `/auth/register` to prevent abuse
