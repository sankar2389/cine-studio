# Cine Studio

AI-native film & video pre-production platform — a StudioBinder-style workflow (Write → Breakdown → Visualize → Plan → Shoot) reimagined around AI agents that auto-extract breakdowns, propose shot lists, generate storyboard images with reference-image consistency, and animate them into image-to-video previs.

## Layout (Nx monorepo, Yarn 1.22.22, scope `@cine-studio/*`)

```
apps/
  api/          NestJS 11 + Prisma 6 + PostgreSQL 16 + BullMQ + MinIO
  web/          Next.js 16 + Tailwind v4 + PWA + Shadcn/Radix
  desktop/      Electron wrapper around web (Cmd/Ctrl shortcuts → IPC)
libs/shared/
  types/        Re-export of Prisma types + DTOs
  auth/         Token key constants
  database/     Re-export of @prisma/client
  ui/           Reserved for cross-app components (empty)
  utils/        Pure helpers (formatDuration, slugify, aspectRatio)
  ai/           Provider catalog metadata (presets, aspect ratios, groups)
devops/docker/
  docker-compose.yml   PostgreSQL 16 + Redis 7 + MinIO
```

## Stack

| Layer       | Choice                                        | Notes                                                                                                      |
| ----------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| API         | NestJS 11                                     | Modules + `RouterModule` (no role prefixes — single app)                                                   |
| ORM         | Prisma 6.19.2                                 | Pinned: 7.x needs Node ≥20.19. Schema at `apps/api/src/prisma/schema.prisma`. CLI needs `--schema=…` flag. |
| DB          | PostgreSQL 16                                 | Single Postgres instance, JSONB used for AI input/output payloads                                          |
| Cache/Queue | Redis 7 + BullMQ                              | Used for long-running AI generation jobs                                                                   |
| Auth        | Local JWT + refresh tokens                    | bcryptjs hashing, `RefreshToken` table for revocation                                                      |
| Storage     | MinIO (S3-compatible)                         | Bucket auto-created on first upload; public-read policy in dev                                             |
| Web         | Next.js 16 + Tailwind v4 + Radix + `next-pwa` | dark theme by default                                                                                      |
| Desktop     | Electron 40 + electron-builder                | wraps the web app, no separate UI                                                                          |
| LLM         | Claude Sonnet 4.6 (default)                   | Anthropic SDK direct                                                                                       |
| Image       | fal.ai default                                | Flux Pro / Ultra. IP-Adapter via `referenceImageUrls`                                                      |
| Video       | fal.ai default                                | Kling / Hailuo / Luma routed through fal                                                                   |

## AI Worker — BullMQ async pipeline

All AI generation jobs run through a single Redis-backed `ai-generation` queue with three processors (`apps/api/src/modules/ai-worker/`):

| Processor             | Concurrency | Jobs                                   |
| --------------------- | ----------- | -------------------------------------- |
| `StoryboardProcessor` | 4           | `submit-storyboard`, `poll-storyboard` |
| `VideoProcessor`      | 2           | `submit-video`, `poll-video`           |
| `StitchProcessor`     | 1           | `stitch-scene-previs` (ffmpeg)         |

Flow per generation request:

1. Controller calls `StoryboardService.generate()` or `VideoService.generate()`.
2. Service writes `Storyboard`/`VideoClip` row + `AIJob` row in PENDING and **enqueues** a submit job. Returns immediately.
3. Worker `handleSubmit` loads the row, calls the provider's `generateImage/generateVideo`, persists `externalJobId`, and either marks SUCCEEDED (sync providers like OpenAI) or enqueues a poll job.
4. Poll jobs self-reschedule with backoff (`pollDelayMs`: 3s → 30s, capped at `MAX_POLL_ATTEMPTS = 60`).
5. Terminal status updates `Storyboard.imageUrl` / `VideoClip.videoUrl` + the `AIJob`.

Worker runs in-process via `@nestjs/bullmq` — no separate process needed for dev. For prod, lift the worker module into a separate `nx serve worker` target.

### Live status from the UI

- `GET /api/ai/jobs/:id` — current row
- `GET /api/ai/jobs/:id/stream` — Server-Sent Events, polls DB every 1.5s until terminal. Public endpoint (EventSource doesn't carry auth headers cleanly; tighten with a query-string token when needed).
- React Query also polls list endpoints with `refetchInterval` while any item is PENDING/RUNNING.

### Scene previs stitching

`POST /api/projects/:pid/videos/scene/:sceneId/stitch` enqueues a `stitch-scene-previs` job. The processor downloads all SUCCEEDED VideoClips for the scene (ordered by `Shot.orderIndex`), runs `ffmpeg -f concat -c copy`, uploads the MP4 to MinIO, and stores it as a `MediaAsset(GENERATED_VIDEO)`. `@ffmpeg-installer/ffmpeg` provides the binary — no system-level install needed.

### Call sheet PDF

`POST /api/projects/:pid/callsheets/:id/pdf` — `CallSheetPdfService` builds a jsPDF doc with scene table + crew/cast table, uploads to MinIO, stores the URL on `CallSheet.pdfUrl`. Sync (no queue needed).

## AI Provider Registry — the unique architecture

All AI providers implement `IAIProvider` (in `apps/api/src/modules/ai/types.ts`).
The `AIRegistry` (`ai-registry.service.ts`) holds every provider as a NestJS singleton and exposes them by capability.

Currently registered:

**LLM (TEXT)**: anthropic, openai, google
**Image gen**: fal, replicate, openai, stability, ideogram, bfl (Flux direct), leonardo, google
**Image-to-video**: fal, replicate, runway, luma, higgsfield, kling, pika, minimax, heygen, synthesia, google

Stub providers (stability/ideogram/bfl/leonardo/minimax/heygen/synthesia/google) expose their model catalogs but don't yet submit jobs — fill in their `generateImage/generateVideo/pollJob` methods when their keys land.

Add a new provider by:

1. Create `apps/api/src/modules/ai/providers/<name>.provider.ts` extending `BaseProvider`
2. Add it to `AIModule` providers list
3. Inject it into `AIRegistry` constructor and add to the registration array

## Key data flow

```
Screenplay (PDF/Fountain/text)
   → ScreenplayService.parseAndPersist
   → Scene[] (auto-split by INT./EXT. slugline)
   → BreakdownService.extractForProject (Claude)
   → Character[] + BreakdownElement[] + SceneBreakdown[]
   → ShotService.generateForScene (Claude → Shot[])
   → PromptBuilder.buildImagePrompt (Claude composes cinematographic prompt)
   → StoryboardService.generate → fal/replicate/openai → Storyboard.imageUrl
   → PromptBuilder.buildVideoMotionPrompt
   → VideoService.generate → fal/runway/luma/higgsfield/kling → VideoClip.videoUrl
   → CallSheetService.draftWithAI groups scenes by location and day
```

## Important — modules vs router

Controllers are imported into `router.module.ts`, not the feature module. Feature modules export services only. This matches the bizbooks pattern and keeps NestRouterModule prefix propagation working if/when role-based route prefixes are added.

## Known workarounds

- `expiresIn` typed `as any` in `auth.module.ts` and `auth.service.ts` (NestJS JWT 11 type quirk).
- Storyboard/Video `seed` is `BigInt` in DB but accepted as `number` in DTO — cast at the boundary.
- File upload typed as `any` (Express.Multer.File namespace issue, same as bizbooks).

## Commands

```bash
yarn install
yarn docker:up                                  # Postgres + Redis + MinIO
yarn db:migrate                                 # Prisma migrations
yarn db:seed                                    # Seed demo users + AI providers
yarn start                                      # api + web in parallel
yarn start:desktop                              # web must be running first
```

Demo accounts (after seed): `admin@cinestudio.dev` / `director@cinestudio.dev` — password `Test@1234`.

## Roadmap

- [x] Scaffold + Prisma schema + 17 AI providers + 5-stage nav
- [x] BullMQ worker — submit + self-rescheduling poll + retries + SSE status stream
- [x] Multi-shot scene previs stitching (ffmpeg concat in worker)
- [x] PDF call sheet export (jsPDF + autoTable, uploaded to MinIO)
- [x] File upload UX — drag-drop reference images via react-dropzone → MinIO
- [ ] Lift worker module into a separate `nx serve worker` target for prod
- [ ] Fill in submit/poll for stub providers (stability, ideogram, bfl, leonardo, minimax, heygen, synthesia, google)
- [ ] Stripboard drag-and-drop (Visualize)
- [ ] Lookbooks (mood board) with drag-drop
- [ ] Per-shot prompt editing UI (current code persists `promptOverride` but no UI surface yet)
- [ ] Mobile (Expo) — deferred
