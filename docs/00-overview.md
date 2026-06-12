# 00 — Overview

## What it is

Cine Studio is an **AI-native film & video pre-production platform**. It mirrors the workflow of StudioBinder (the leading non-AI tool in this space) but every stage is driven by AI agents.

A typical user journey:

1. **Write** — upload a screenplay (Fountain / plain text / PDF), or write in-app
2. **Breakdown** — one click → Claude reads every scene and extracts cast, props, wardrobe, vehicles, locations, SFX/VFX, makeup, stunts, etc.
3. **Visualize → Shot List** — one click per scene → Claude proposes a cinematographer-style shot list with type/angle/lens/movement
4. **Visualize → Storyboards** — one click per shot → image generator (fal.ai Flux by default) produces a board, with optional reference images for character and style lock
5. **Visualize → AI Video** — one click per storyboard → image-to-video model (Kling / Runway / Luma / Higgsfield / Pika …) animates the board into a 5–10s clip
6. **Visualize → Stitch** — one click per scene → ffmpeg concatenates all shot clips into a single scene previs MP4
7. **Plan** — contacts, tasks, calendar, media library
8. **Shoot** — auto-drafted call sheets, with PDF export

## Who it's for

| Persona                             | What they need                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Indie filmmakers / shorts directors | A way to previs a script in an afternoon, not a fortnight                              |
| Music-video / commercial directors  | Fast pitches with storyboard + animatic ready to show clients                          |
| Web series & reel creators          | An end-to-end pipeline from script idea to shareable previs                            |
| Pre-vis houses                      | A higher-leverage tool than manually building boards in Procreate / hand-keying Runway |
| AI-content creators                 | A workflow-shaped interface around the model zoo they already use                      |

## What it is _not_

- **Not a post-production NLE.** This is pre-production — the output is a previs reel, a shot list, a breakdown, and a call sheet. Final picture editing happens elsewhere (DaVinci, Premiere, FCP).
- **Not a SaaS yet.** This is a self-hosted monorepo. There's no multi-tenancy boundary beyond per-user-owned projects; turn-key SaaS would need org accounts, billing, per-org API key vault, rate limits per plan, etc. — none of which are in scope today.
- **Not an "all-in-one Sora".** It's an **orchestrator** over many models, not a model. The thesis is that the best previs flow doesn't come from picking one video model — it comes from picking the right model per shot (e.g. Higgsfield for camera-led cinematic, Kling for performance, Luma for keyframe interpolation).

## Why this shape

Two architectural bets:

### 1. AI is a workflow, not a feature

StudioBinder has chat-style AI bolted on. Cine Studio inverts that: the **screenplay drives every downstream artifact**. Edit a scene → re-run breakdown → re-propose shots → re-render boards. The data model preserves the chain so a future "regenerate downstream" button is a small change, not a re-architecture.

### 2. Provider abstraction over single-vendor lock-in

17 AI providers are registered behind one interface (`IAIProvider`). The UI lets a user pick a provider/model **per generation**, so as new SOTA models drop (and they drop every quarter) you only need to add an adapter, not redesign the UI. fal.ai is the default for both image and video because it's the broadest single-API surface; Anthropic Claude is the default LLM.

## Stack at a glance

- **Monorepo**: Nx 19.8 · Yarn 1.22 · scope `@cine-studio/*`
- **API**: NestJS 11 · Prisma 6.19.2 · PostgreSQL 16 · BullMQ + Redis 7 · MinIO (S3-compatible)
- **Web**: Next.js 16 · Tailwind v4 · Radix · next-pwa · TanStack Query
- **Desktop**: Electron 40 wrapping the web (no separate UI)
- **AI**: Claude (LLM) · fal.ai (image+video) · 15 others behind the same interface
- **Auth**: local JWT + refresh tokens (no Clerk / no third-party identity)

## Repo layout

```
cine-studio/
  apps/
    api/          NestJS — all backend logic, the AI worker, ffmpeg, jsPDF
    web/          Next.js PWA
    desktop/      Electron wrapper
  libs/shared/
    types/        Prisma re-exports + shared DTOs
    auth/         Token storage keys
    database/     @prisma/client re-export
    utils/        Pure helpers
    ai/           Provider catalog metadata (presets, aspect ratios)
    ui/           (reserved)
  devops/docker/
    docker-compose.yml   Postgres + Redis + MinIO
  docs/                  This documentation
  CLAUDE.md              Terse architectural summary for AI assistants
  README.md              Quick start
```

## Where to go next

- Building locally? → [10-development.md](./10-development.md)
- Understanding how data flows? → [04-workflow.md](./04-workflow.md)
- Adding a provider? → [03-ai-providers.md](./03-ai-providers.md)
- Hitting BullMQ? → [05-bullmq-pipeline.md](./05-bullmq-pipeline.md)
