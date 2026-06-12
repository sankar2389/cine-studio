# 01 — Architecture

## System diagram

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          Cine Studio (single host)                       │
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐    │
│  │ Web (Next.js)│    │ Desktop      │    │ External clients         │    │
│  │ :3000 PWA    │    │ (Electron 40)│    │ (curl, Postman, mobile)  │    │
│  └──────┬───────┘    └──────┬───────┘    └──────────┬───────────────┘    │
│         │ HTTPS              │ loadURL              │                    │
│         └──────────────┬─────┴──────────────────────┘                    │
│                        │                                                 │
│                        ▼                                                 │
│         ┌────────────────────────────────┐                               │
│         │ NestJS API (apps/api) :4000    │                               │
│         │  • Auth (local JWT)            │                               │
│         │  • REST controllers            │                               │
│         │  • AI Provider Registry        │                               │
│         │  • BullMQ producer + worker    │                               │
│         │  • ffmpeg (stitch processor)   │                               │
│         │  • jsPDF (call sheet PDF)      │                               │
│         └──────┬────────────┬────────────┘                               │
│                │            │                                            │
│      ┌─────────┘            └─────────┐                                  │
│      ▼                                ▼                                  │
│ ┌────────────┐     ┌─────────────┐    ┌────────────┐  ┌──────────────┐   │
│ │ PostgreSQL │     │ Redis (Bull)│    │ MinIO (S3) │  │ External AI  │   │
│ │  :5432     │     │  :6379      │    │  :9000     │  │ fal/Claude/  │   │
│ │  Prisma    │     │             │    │  bucket    │  │ Runway/Luma/ │   │
│ └────────────┘     └─────────────┘    └────────────┘  │ Higgsfield…  │   │
│                                                       └──────────────┘   │
└──────────────────────────────────────────────────────────────────────────┘
```

## Process model

In **development**, everything except the AI providers and the three databases runs in one Node process per app:

- `nx serve api` runs NestJS on :4000 — this includes the BullMQ worker, the ffmpeg child process, jsPDF, AND the HTTP server. They share a single Prisma connection pool.
- `nx serve web` runs Next.js on :3000.
- `nx serve desktop` launches Electron, which `loadURL`s the already-running Next.js dev server.

In **production**, the BullMQ worker should be lifted into its own process so HTTP API workers and long-running ffmpeg / image-gen polling don't fight for the event loop. See [09-deployment.md](./09-deployment.md).

## The monorepo

Nx 19.8 + Yarn 1.22.22 workspaces. Scope is `@cine-studio/*`. The TypeScript path aliases in [`tsconfig.base.json`](../tsconfig.base.json) tie everything together:

| Alias                       | Resolves to                      |
| --------------------------- | -------------------------------- |
| `@cine-studio/shared-types` | `libs/shared/types/src/index.ts` |
| `@cine-studio/shared-utils` | `libs/shared/utils/src/index.ts` |
| `@cine-studio/shared-ai`    | `libs/shared/ai/src/index.ts`    |
| `@app/*`                    | `apps/api/src/*`                 |
| `@common/*`                 | `apps/api/src/common/*`          |
| `@config/*`                 | `apps/api/src/configs/*`         |
| `@modules/*`                | `apps/api/src/modules/*`         |
| `@router/*`                 | `apps/api/src/router/*`          |

These aliases work both at compile time (for `nx build`) and at runtime (NestJS uses `tsconfig-paths` via `webpack`). When adding a new module, prefer `@modules/foo/foo.service` over relative imports — it makes refactoring trivial.

## The API layer

Stock NestJS 11 with one important convention: **controllers are registered in `router/router.module.ts`, not in feature modules**. Feature modules export services only. This mirrors the bizbooks pattern and keeps route-prefix propagation working if/when role-scoped routes are added (e.g. `/admin/*`, `/owner/*`).

Top-level structure:

```
apps/api/src/
  app/                 AppModule — pulls in everything via RouterModule
  common/
    database/          PrismaService (singleton, OnModuleInit/Destroy)
    decorators/        @CurrentUser, @Public, @Roles
    guards/            JwtAuthGuard (global via APP_GUARD), RolesGuard
  configs/             registerAs() configs for app/auth/db/redis/storage/ai
  modules/
    auth/              register/login/refresh/logout + JwtStrategy
    project/           CRUD on Project entity
    screenplay/        Upload + fountain-parser + scene splitting
    scene/             Scene CRUD (read-mostly)
    breakdown/         Claude-driven element extraction
    character/         CRUD on Character entity
    shot/              Claude-driven shot list generation
    storyboard/        Image gen (enqueues to ai-worker)
    video/             Image-to-video + scene stitching
    location/          CRUD
    contact/           CRUD
    task/              CRUD
    callsheet/         CRUD + AI draft + PDF export
    media/             MinIO upload + listing
    ai/                Provider registry + IAIProvider + 17 adapters
    ai-worker/         BullMQ queue + 3 processors + SSE controller
    health/            /health endpoint
  router/
    router.module.ts   Registers ALL controllers + imports ALL feature modules
  prisma/
    schema.prisma      24 models
    seed.ts            Demo users + AI provider catalog rows
  main.ts              bootstrap()
```

## The web layer

Next.js 16 with the App Router. Three route groups:

- `app/(auth)/login`, `app/(auth)/register` — public, no chrome
- `app/(app)/...` — authenticated layout with sidebar
- `app/(app)/projects/[slug]/...` — sidebar grows to show 5-stage navigation contextually

State lives in three places:

- **TanStack React Query** for all server state — see `apps/web/lib/api.ts` for typed endpoint helpers
- **`localStorage`** for `cs.accessToken`/`cs.refreshToken`/`cs.user` (key constants exported from `@cine-studio/shared-auth`)
- **Local component state** for forms (no Redux / Zustand needed at this scope)

Styling is Tailwind v4 + Radix primitives + `lucide-react` icons. The dark theme is the default; CSS variables in `app/globals.css` drive the colour system via `oklch()` so it adapts to light mode without a JS toggle on the variables.

The PWA layer is `next-pwa` — service worker only kicks in for `NODE_ENV=production`. Manifest at `apps/web/public/manifest.json`.

## The desktop layer

Electron 40 wrapping the web app. The Electron process:

1. Loads `http://localhost:3000` (configurable via `CINE_WEB_URL`)
2. Exposes a small `cineStudio` global to the renderer via the [preload script](../apps/desktop/src/preload/index.js) (`getAppInfo`, `getApiUrl`, `onNavigate`)
3. Installs an app menu with `Cmd/Ctrl+H/P/T/,` to navigate via IPC → renderer listener

For prod the renderer is still served from a bundled Next.js build (via `electron-serve`) — the dependency is already in `devDependencies` for when you wire the production build target.

## Data persistence

| Datastore     | What lives there                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL 16 | All structured business data — users, projects, scenes, shots, storyboards, video clips, AI providers/jobs, etc. JSONB columns store provider input/output blobs. |
| Redis 7       | BullMQ job queue. Ephemeral — losing Redis only loses in-flight jobs, all completed state is in Postgres.                                                         |
| MinIO         | Binary assets — uploaded references, generated images, generated videos, PDFs. Bucket is `cine-studio`, public-read in dev.                                       |

Prisma's `@prisma/client` is generated against the schema at `apps/api/src/prisma/schema.prisma`. The schema flag is required on every CLI invocation; the `db:*` scripts in [`package.json`](../package.json) handle this for you.

## Configuration

Everything reads `process.env` via NestJS `ConfigModule.forRoot({ load: [...] })`. Configs are namespaced by `registerAs`:

| Namespace  | Keys                                                                                             | Source                                       |
| ---------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `app`      | `port`, `env`, `corsOrigin`                                                                      | `APP_PORT`, `NODE_ENV`, `CORS_ORIGIN`        |
| `auth`     | `jwtSecret`, `jwtExpiresIn`, `refreshSecret`, `refreshExpiresIn`, `bcryptRounds`                 | `JWT_*`, `BCRYPT_ROUNDS`                     |
| `database` | `url`                                                                                            | `DATABASE_URL`                               |
| `redis`    | `host`, `port`                                                                                   | `REDIS_HOST`, `REDIS_PORT`                   |
| `storage`  | `endpoint`, `region`, `accessKey`, `secretKey`, `bucket`, `forcePathStyle`                       | `S3_*`                                       |
| `ai`       | per-provider `{ apiKey }` + `defaultLlmProvider`, `defaultImageProvider`, `defaultVideoProvider` | `<PROVIDER>_API_KEY` / `_KEY` / `_API_TOKEN` |

See [`.env.example`](../.env.example) for the full list.

## Cross-cutting concerns

- **CORS**: configured in `main.ts` from `CORS_ORIGIN` (comma-separated). Defaults to `http://localhost:3000,http://localhost:3001`.
- **Validation**: global `ValidationPipe` with `whitelist + forbidNonWhitelisted + transform`. All DTOs use `class-validator` decorators.
- **Rate limiting**: `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])` — 100 req/min globally.
- **Security headers**: `helmet()` with `crossOriginResourcePolicy: false` so MinIO-hosted images load.
- **Compression**: `compression()` enabled.
- **Swagger**: auto-generated at `/api/docs` from `@ApiTags`, `@ApiBearerAuth`, DTO decorators.
- **Audit**: an `AuditLog` table exists but no global interceptor yet writes to it — see roadmap.
- **Error handling**: stock NestJS exception filter. No custom global filter yet.

## Where to go next

- The data model in depth → [02-data-model.md](./02-data-model.md)
- The 17-provider AI registry → [03-ai-providers.md](./03-ai-providers.md)
- BullMQ flows → [05-bullmq-pipeline.md](./05-bullmq-pipeline.md)
