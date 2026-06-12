# 10 — Development setup

Zero-to-running, plus debugging tips.

## Prereqs

| Tool           | Version          | Why                                                                  |
| -------------- | ---------------- | -------------------------------------------------------------------- |
| Node.js        | ≥ 20.11          | NestJS 11 + Prisma 6 floor                                           |
| Yarn           | 1.22.x (Classic) | Workspaces; do NOT use Yarn 4 / pnpm without updating `package.json` |
| Docker Desktop | recent           | Postgres + Redis + MinIO                                             |
| Git            | any              |                                                                      |

Check:

```bash
node --version    # v20.11.0 or higher
yarn --version    # 1.22.22
docker --version  # any modern
```

## First-time setup

```bash
cd C:/Product/cine-studio

# 1. Install deps
yarn install

# 2. Create your .env
cp .env.example .env
# Edit .env — minimum required for the MVP path:
#   ANTHROPIC_API_KEY=sk-ant-...     (for breakdown + prompt building)
#   FAL_KEY=...                       (for image + video gen)

# 3. Start infra
yarn docker:up
# Spins up:
#   • PostgreSQL 16 on :5432
#   • Redis 7 on :6379
#   • MinIO on :9000 (console :9001)

# 4. Generate Prisma client
yarn db:generate

# 5. Apply migrations
yarn db:migrate
# (first run: prompts for migration name, e.g. "init")

# 6. Seed demo data
yarn db:seed
# Creates:
#   • admin@cinestudio.dev / Test@1234 (OWNER)
#   • director@cinestudio.dev / Test@1234 (DIRECTOR)
#   • 17 AIProvider rows

# 7. Run it
yarn start
# Starts both api (:4000) and web (:3000) in parallel

# 8. (optional) Desktop wrapper
yarn start:desktop
```

Open <http://localhost:3000>. Log in with the seeded admin account.

## Daily workflow

```bash
yarn start              # api + web in parallel
yarn start:api          # api only
yarn start:web          # web only
yarn start:desktop      # Electron — web must be running

yarn db:migrate         # after editing schema.prisma
yarn db:studio          # browse data at :5555
yarn db:generate        # regenerate Prisma client (rarely needed standalone)

yarn lint
yarn test
yarn format             # prettier --write .

yarn docker:up          # bring up postgres/redis/minio
yarn docker:down        # tear down (keeps volumes)
```

## Environment file (`.env`)

The most useful defaults to override during dev:

```bash
# Required for the AI flow
ANTHROPIC_API_KEY=sk-ant-…
FAL_KEY=…

# Optional — only if you want to test specific providers
REPLICATE_API_TOKEN=
RUNWAY_API_KEY=
LUMA_API_KEY=
HIGGSFIELD_API_KEY=
KLING_API_KEY=
PIKA_API_KEY=
OPENAI_API_KEY=        # if you want OpenAI instead of Anthropic for LLM

# Switch defaults
DEFAULT_LLM_PROVIDER=anthropic
DEFAULT_IMAGE_PROVIDER=fal
DEFAULT_VIDEO_PROVIDER=fal
```

You don't need every key — providers without a key are visibly disabled in the UI dropdowns.

## Hot reload

- **API**: NestJS's `webpack` watcher auto-reloads on file save. Logs are in the same terminal as `yarn start:api`.
- **Web**: Next.js fast refresh — most edits hot-replace without losing state. Layout/provider changes do a full reload.
- **Desktop**: not hot — Electron reloads only on Cmd/Ctrl+R or restart.

## Browsing data

```bash
yarn db:studio
# Opens Prisma Studio on http://localhost:5555 — read/write every table
```

Or connect with any Postgres client to `postgresql://cinestudio:cinestudio@localhost:5432/cinestudio`.

For MinIO objects: <http://localhost:9001> (user `cinestudio`, password `cinestudio`).

## Browsing the API

Swagger at <http://localhost:4000/api/docs>. Click "Authorize", paste your JWT (from `localStorage.cs.accessToken` after logging in to the web app), and you can exercise any endpoint.

## Common gotchas

### "Prisma client not generated"

Run `yarn db:generate`. Add it to your shell aliases — it's the fix for half of all schema-related errors.

### "Cannot find module '@prisma/client'"

You probably edited the schema but didn't regenerate. `yarn db:generate`.

### Migrations out of sync

```bash
yarn prisma migrate reset --schema=apps/api/src/prisma/schema.prisma
# Nukes the DB, reapplies all migrations, re-seeds. Dev only.
```

### "ECONNREFUSED 127.0.0.1:5432" or "6379" or "9000"

Docker isn't running, or `yarn docker:up` failed silently. `docker ps` should show three `cine-*` containers.

### Web shows "API not reachable"

Check:

1. `yarn start:api` is running and reached `Cine Studio API on http://localhost:4000`
2. `NEXT_PUBLIC_API_URL` isn't pointing somewhere unexpected
3. Browser console doesn't show CORS errors — `CORS_ORIGIN` in `.env` must include `http://localhost:3000`

### Storyboard / video generation stuck in PENDING

1. Check the API logs — `[StoryboardProcessor]` should log when it picks up a job
2. Check the provider key is set in `.env`
3. Check Redis is up: `docker exec -it cine-redis redis-cli ping` should return `PONG`
4. The provider may genuinely be slow (fal can take 30s+, Runway can take 2-5min). Wait it out before assuming a bug.

### "JWT secret is empty"

Set `JWT_SECRET` and `JWT_REFRESH_SECRET` in `.env`. The defaults in `.env.example` are placeholders.

### Yarn install fails with peer dep warnings

Most peer dep warnings are noise — Nx + Next + React 19 + Prisma 6 have lots of cross-version warnings. As long as install completes, you're fine. If it fails outright, post the error.

### Port 3000 / 4000 / 5432 already in use

```bash
# Find the offender
netstat -ano | findstr :3000     # Windows
lsof -i :3000                    # Mac/Linux
```

Kill the process or change the port in `.env`/`.env.example`.

## Working on the schema

```bash
# 1. Edit apps/api/src/prisma/schema.prisma
# 2. Generate the migration
yarn db:migrate
# (prompts for migration name)
# 3. Restart API — Prisma client is auto-regenerated as part of migrate
```

For non-breaking additions (new model, new optional column), this is enough. For breaking changes (renaming a column, changing a type), you may need to write a custom data migration. See `apps/api/src/prisma/migrations/<timestamp>_<name>/migration.sql`.

## Working on the AI registry

The fastest dev loop:

```bash
# Terminal 1
yarn start:api

# Terminal 2 — curl test
curl -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@cinestudio.dev","password":"Test@1234"}' | jq

# grab accessToken from response, then:
TOKEN=...

# List providers
curl http://localhost:4000/api/ai/providers?capability=IMAGE \
  -H "Authorization: Bearer $TOKEN" | jq

# Trigger a generation (assuming you have a Storyboard.shotId)
curl -X POST http://localhost:4000/api/projects/PROJECTID/storyboards/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"shotId":"SHOTID","providerKey":"fal"}'

# Check the AIJob
curl http://localhost:4000/api/ai/jobs/JOBID -H "Authorization: Bearer $TOKEN" | jq
```

## Working on the web

Most pages are simple enough to edit in-place. The patterns to learn:

- **Data fetching**: TanStack Query — `useQuery({ queryKey, queryFn })`
- **Mutations**: `useMutation({ mutationFn, onSuccess, onError })` + `qc.invalidateQueries`
- **Forms**: plain controlled `useState` for now; reach for `react-hook-form` when fields exceed ~5
- **Styling**: Tailwind utility classes, occasional inline `style={}` for dynamic values
- **Icons**: `lucide-react` — Google "lucide icon list" for the catalog

To preview the Tailwind dark theme changes: nothing — it's dark by default.

To toggle light mode for testing: in console, `document.documentElement.classList.remove('dark')`.

## Working on the worker

The worker code is in `apps/api/src/modules/ai-worker/`. Restart the API (`yarn start:api`) to reload — BullMQ doesn't hot-reload its processors cleanly.

To inspect jobs without a UI:

```bash
docker exec -it cine-redis redis-cli
> KEYS bull:ai-generation:*
> HGETALL bull:ai-generation:<jobId>
```

Or wire Bull Board (see [05-bullmq-pipeline.md](./05-bullmq-pipeline.md)) for a friendly UI.

## Debugging recipes

### "I want to see what the AI actually returned"

Every generation creates an `AIJob` row with `inputJson` and `outputJson`. In Prisma Studio, filter `AIJob` by `kind` and inspect the JSON.

### "I want to retry a failed job manually"

```ts
// Easiest: in the web app, just click "Generate" again — it creates a new job, ignores the failed one.
// Or in the DB: update the storyboard to PENDING and re-enqueue:
await prisma.storyboard.update({ where: { id }, data: { status: 'PENDING' } });
await aiJobService.enqueueSubmitStoryboard({ storyboardId: id, prompt, ... });
```

### "I want to use a provider that's not registered yet"

See [03-ai-providers.md](./03-ai-providers.md) → "Adding a new provider".

### "The Fountain parser doesn't recognize my scene"

It's regex-based and minimal. Check that your slugline matches:

```
INT. LOCATION - TIME
INT./EXT. LOCATION - TIME
EXT LOCATION - TIME      (period optional)
I/E LOCATION
```

If your screenplay has unusual formatting, edit `apps/api/src/modules/screenplay/fountain-parser.ts` or swap in the real `fountain-js` library (already in deps but not yet wired).

### "MinIO uploads fail with CORS"

The MinIO bucket policy is set in `MediaService.ensureBucket` for public read but not CORS. If you're calling MinIO directly from the browser (e.g. via a presigned URL), add a CORS configuration:

```bash
docker exec -it cine-minio mc admin policy add ...
```

Easier: keep uploads server-side via `/api/media/upload` for dev.

## Linting & formatting

```bash
yarn lint                    # ESLint across all apps
yarn lint --fix              # auto-fix
yarn format                  # prettier --write .
```

Lint-staged is configured in `package.json` so `git commit` auto-formats. Pre-commit hook via `husky` is installed by `yarn install` (the `prepare` script).

## Testing

`jest` is configured but no tests are written yet. To add one:

```ts
// apps/api/src/modules/screenplay/fountain-parser.spec.ts
import { parseFountain } from "./fountain-parser";

describe("parseFountain", () => {
  it("splits on INT. slugline", () => {
    const scenes = parseFountain("INT. KITCHEN - DAY\n\nbody");
    expect(scenes).toHaveLength(1);
    expect(scenes[0].intExt).toBe("INT");
  });
});
```

```bash
yarn nx test api
yarn nx test web
```

## Where to ask for help

In-repo docs first (this directory). If you're stuck on something repo-specific, the [CLAUDE.md](../CLAUDE.md) is a focused architectural summary that an AI assistant can use to answer your question.

For external services:

- **NestJS**: https://docs.nestjs.com/
- **Prisma**: https://www.prisma.io/docs
- **BullMQ**: https://docs.bullmq.io/
- **Next.js**: https://nextjs.org/docs
- **fal.ai**: https://fal.ai/docs
- **Anthropic**: https://docs.anthropic.com/
