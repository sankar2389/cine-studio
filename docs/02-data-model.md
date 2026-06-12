# 02 — Data model

The whole schema lives in [`apps/api/src/prisma/schema.prisma`](../apps/api/src/prisma/schema.prisma). 24 models, organized around the 5-stage workflow.

## ER overview

```
                   ┌──────┐
                   │ User │──owns──┐
                   └──────┘        ▼
                      │       ┌─────────┐
                      │       │ Project │◄────┐
                  member│     └────┬────┘     │
                      │            │          │
                      └─►┌───────────────┐    │
                         │ ProjectMember │    │
                         └───────────────┘    │
                                              │
        ┌──────Screenplay──┐                  │
        │                  ▼                  │
        │                Scene────────────────┤
        │                  │ │ │              │
        │                  │ │ │ ┌────────────┴──┐
        │                  │ │ │ │ BreakdownElement
        │                  │ │ │ │  ─SceneBreakdown┐
        │                  │ │ │ └───────────┐    │
        │                  │ │ ▼             │    │
        │                  │ │ Shot ◄────────┘    │
        │                  │ │  │                 │
        │                  │ │  ├─►Storyboard ◄───┤
        │                  │ │  │       │         │
        │                  │ │  │       ▼         │
        │                  │ │  └─►VideoClip ◄────┤
        │                  │ │                    │
        │                  │ └─►CallSheetScene ◄──┤
        │                  │     │                │
        │                  ▼     ▼                │
        │             CallSheet ──CallSheetContact│
        │                  │                      │
        │                  ▼                      │
        │              Location ◄─────────────────┤
        │              Contact ◄──────────────────┤
        │              Task ◄─────────────────────┤
        │              MediaAsset ◄───────────────┤
        │              Character ◄────────────────┘
        └──────────────────────────────────────────
              ┌─────────────────────────────┐
              │ AI catalog & jobs           │
              │ AIProvider ─AIModel         │
              │   │                         │
              │   └─►AIJob ─►Storyboard     │
              │           └►VideoClip       │
              └─────────────────────────────┘
```

## Auth & users

### `User`

Holds account credentials and the **global** role (not the per-project role).

| Field          | Type       | Notes                                                      |
| -------------- | ---------- | ---------------------------------------------------------- |
| `id`           | `cuid()`   |                                                            |
| `email`        | unique     |                                                            |
| `passwordHash` | bcrypt     |                                                            |
| `role`         | `UserRole` | `OWNER \| ADMIN \| PRODUCER \| DIRECTOR \| CREW \| VIEWER` |
| `isActive`     | bool       | tombstone toggle                                           |
| `lastLoginAt`  | nullable   |                                                            |

A user can `OWN` many `Project`s and be a member of many more (`ProjectMember`).

### `RefreshToken`

SHA-256 hash of the raw refresh token. Raw token is returned to client once, hash is stored. On refresh we look up by hash, revoke it, and issue a new pair (rotation).

| Field       | Notes                                           |
| ----------- | ----------------------------------------------- |
| `tokenHash` | unique, sha256 of raw                           |
| `expiresAt` | based on `JWT_REFRESH_EXPIRES_IN` (default 30d) |
| `revokedAt` | set on rotation, logout, or compromise          |

## Projects

### `Project`

The production. One project = one film/series/episode/commercial/etc.

| Field                | Type            | Notes                                                                                                             |
| -------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `slug`               | unique          | URL-safe; auto-deduplicated on collision                                                                          |
| `type`               | `ProjectType`   | FEATURE_FILM / SHORT_FILM / SERIES / EPISODE / MUSIC_VIDEO / COMMERCIAL / DOCUMENTARY / WEB_SERIES / REEL / OTHER |
| `status`             | `ProjectStatus` | DEVELOPMENT / PRE_PRODUCTION / PRODUCTION / POST_PRODUCTION / COMPLETED / ARCHIVED                                |
| `genre`              | `String[]`      | free-form tags                                                                                                    |
| `budgetMinor`        | `BigInt?`       | smallest currency unit, e.g. paise/cents                                                                          |
| `currency`           | `String`        | ISO 4217, default `INR`                                                                                           |
| **`visualStyleRef`** | `String?`       | URL to a default style reference image used by every storyboard in the project unless overridden                  |

`ProjectMember` is the join table — `(projectId, userId)` unique + a per-project `role`.

## Write stage

### `Screenplay`

A file or pasted text. One project can have many (drafts, revisions, alt cuts).

| Field                    | Notes                                                         |
| ------------------------ | ------------------------------------------------------------- |
| `format`                 | `FOUNTAIN / FDX / PDF / TXT / PLAIN_TEXT` — drives the parser |
| `sourceUrl`              | optional MinIO URL if uploaded                                |
| `rawText`                | the full text (postgres `@db.Text`)                           |
| `parsedAt`               | set after `ScreenplayService.parseAndPersist` runs            |
| `pageCount`, `wordCount` | derived                                                       |

### `Scene`

The atomic unit. Created by the fountain parser, one row per slugline.

| Field                  | Notes                                                                            |
| ---------------------- | -------------------------------------------------------------------------------- |
| `sceneNumber`          | unique within project; "1", "12A"                                                |
| `orderIndex`           | int — for reordering after renumber                                              |
| `intExt`               | `INT / EXT / INT_EXT`                                                            |
| `locationLabel`        | slugline location, uppercased                                                    |
| `timeOfDay`            | enum: DAY/NIGHT/DAWN/DUSK/MORNING/AFTERNOON/EVENING/CONTINUOUS/LATER/UNSPECIFIED |
| `heading`              | full slugline as written                                                         |
| `content`              | full scene body (Text)                                                           |
| `summary`              | AI-generated one-liner (Text)                                                    |
| `estimatedDurationSec` | derived: 1 page ≈ 60s, or AI-estimated                                           |
| `scriptColor`          | stripboard color override                                                        |

`@@unique([projectId, sceneNumber])` — moving a scene means updating `sceneNumber` + `orderIndex`.

## Breakdown stage

### `Character`

| Field                  | Notes                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                 | unique per project                                                                                                                             |
| `visualRefUrl`         | MinIO URL — reference image for IP-Adapter / PuLID character lock                                                                              |
| **`visualPromptSeed`** | canonical prompt fragment, e.g. "ANA, 28, athletic build, short black bob, freckles" — auto-included in image prompts featuring this character |
| `castContactId`        | link to `Contact` once cast                                                                                                                    |

### `BreakdownElement`

The actual breakdown line item. Unique per `(projectId, category, name)`.

| Field                | Notes                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `category`           | 21 values incl. CAST, PROPS, WARDROBE, VEHICLES, ANIMALS, SET_DRESSING, SPECIAL_EFFECTS, etc. |
| `color`              | optional standard breakdown color (e.g. yellow=cast)                                          |
| `estimatedCostMinor` | optional cost                                                                                 |

### `SceneBreakdown`

Join table: which elements appear in which scene.

`@@unique([sceneId, elementId])` + `quantity` per scene.

## Visualize stage

### `Shot`

Output of `ShotService.generateForScene` — one row per shot in the shot list. Has cinematographer-level metadata.

| Field                               | Notes                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| `shotNumber`                        | "1", "1A", "1B" — unique within scene                                              |
| `orderIndex`                        | int                                                                                |
| `type`                              | `ShotType` (16 values: EXTREME_WIDE … EXTREME_CLOSE_UP, POV, OTS, INSERT, AERIAL…) |
| `angle`                             | `CameraAngle` (8 values)                                                           |
| `movement`                          | `CameraMovement` (14 values)                                                       |
| `lensMM`                            | float — 35mm equivalent                                                            |
| `description`, `action`, `dialogue` | Text                                                                               |
| `durationSec`                       | float                                                                              |
| `characterIds`                      | `String[]` — which characters are present                                          |
| **`generatedPrompt`**               | auto-built image prompt (Claude composes from shot context)                        |
| **`promptOverride`**                | user-edited prompt (takes precedence on next generation)                           |

### `Storyboard`

One row per generated image. A shot can have many storyboards (variants).

| Field                                                        | Notes                                                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `variantIndex`                                               | 0..N                                                                                   |
| `isSelected`                                                 | only one per shot — used downstream by video gen                                       |
| `imageUrl`, `thumbUrl`                                       | populated when SUCCEEDED                                                               |
| `width`, `height`, `aspectRatio`                             | set on success                                                                         |
| `prompt`, `negativePrompt`, `seed`, `guidanceScale`, `steps` | exact gen params (reproducibility)                                                     |
| **`referenceUrls`**                                          | `String[]` — IP-Adapter / ControlNet / character / style refs flattened into one array |
| `providerId`                                                 | FK to `AIProvider`                                                                     |
| `modelKey`                                                   | provider-native model id (e.g. `fal-ai/flux-pro/v1.1`)                                 |
| `status`                                                     | `GenerationStatus` — drives UI spinner/error                                           |
| `jobId`                                                      | FK to `AIJob` for status streaming                                                     |

### `VideoClip`

One row per generated video clip.

| Field                                               | Notes                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| `source`                                            | `IMAGE_TO_VIDEO / TEXT_TO_VIDEO / IMAGE_INTERPOLATION / REFERENCE_TO_VIDEO` |
| `storyboardId`                                      | optional — which board the clip was generated from                          |
| `videoUrl`, `posterUrl`, `thumbUrl`                 | populated when SUCCEEDED                                                    |
| `durationSec`, `fps`, `width`, `height`             | populated from provider response                                            |
| `motionPrompt`                                      | Claude-composed motion instruction                                          |
| `startImageUrl`, `endImageUrl`                      | i2v: start frame; interpolation: also end frame                             |
| `referenceUrls`                                     | `String[]`                                                                  |
| `seed`, `modelKey`, `providerId`, `status`, `jobId` | as `Storyboard`                                                             |

## Plan stage

| Model      | Purpose                                                            |
| ---------- | ------------------------------------------------------------------ |
| `Location` | Filming locations with lat/lon, contact, permit status, image URLs |
| `Contact`  | Cast/crew/vendor/client/agency with role, department, rate, agency |
| `Task`     | Standard task: assignee, due, status, priority, tags               |

## Shoot stage

### `CallSheet`

| Field                                                    | Notes                                        |
| -------------------------------------------------------- | -------------------------------------------- |
| `shootDay`                                               | int — unique per project                     |
| `shootDate`                                              | DateTime                                     |
| `generalCallTime`                                        | DateTime                                     |
| `locationId`                                             | FK                                           |
| `weatherSummary`, `sunrise`, `sunset`, `nearestHospital` | AI-enriched fields                           |
| `pdfUrl`                                                 | populated after `CallSheetPdfService.render` |
| `isAIGenerated`                                          | bool                                         |

### `CallSheetScene` / `CallSheetContact`

Join tables linking a call sheet to scenes (with order) and contacts (with per-person call times).

## Media

### `MediaAsset`

Every binary asset uploaded or generated — MinIO-backed.

| Field      | Notes                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`     | `IMAGE / VIDEO / AUDIO / DOCUMENT / STORYBOARD_REFERENCE / CHARACTER_REFERENCE / STYLE_REFERENCE / GENERATED_IMAGE / GENERATED_VIDEO / OTHER` — used by the UI to filter the Media Library |
| `s3Key`    | unique — the MinIO object key                                                                                                                                                              |
| `url`      | full public URL                                                                                                                                                                            |
| `tags`     | `String[]`                                                                                                                                                                                 |
| `metadata` | `Json?`                                                                                                                                                                                    |

## AI catalog & jobs

### `AIProvider`

One row per provider known to the system. Seeded by `prisma/seed.ts`. The `AIRegistry` auto-upserts these on first use.

| Field          | Notes                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `key`          | unique — "fal", "runway", …                                                                                                           |
| `displayName`  | UI label                                                                                                                              |
| `isEnabled`    | global on/off (e.g. admin disables a provider you're not paying for)                                                                  |
| `capabilities` | `AICapability[]` — TEXT, IMAGE, IMAGE_EDIT, IMAGE_TO_IMAGE, IMAGE_TO_VIDEO, TEXT_TO_VIDEO, VIDEO_TO_VIDEO, AUDIO, TTS, STT, EMBEDDING |

**API keys are NOT stored in this table.** They come from `process.env` via `ai.config.ts`. For per-org keys (future SaaS), add an `OrgAIKey` table with encrypted values.

### `AIModel`

Models offered by a provider. Used to populate the model dropdown per provider. Populated dynamically by `AIRegistry.catalog()` rather than seeded.

### `AIJob`

The single source of truth for any AI generation.

| Field                      | Notes                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`                     | `SCREENPLAY_PARSE / SCENE_SUMMARIZE / BREAKDOWN_EXTRACT / SHOT_LIST_GENERATE / PROMPT_BUILD / STORYBOARD_GENERATE / VIDEO_GENERATE / CALL_SHEET_DRAFT / GENERIC_LLM` |
| `externalJobId`            | provider-side ID for polling                                                                                                                                         |
| `status`                   | `GenerationStatus`                                                                                                                                                   |
| `inputJson`                | exact request to the provider                                                                                                                                        |
| `outputJson`               | exact response from the provider (URLs, etc.)                                                                                                                        |
| `errorMessage`             | nullable                                                                                                                                                             |
| `costUsd`, `durationMs`    | for analytics                                                                                                                                                        |
| `storyboard` / `videoClip` | back-reference one-to-one (an AIJob produces at most one of these)                                                                                                   |

## Audit

`AuditLog` — placeholder table with `userId / action / resource / resourceId / metadata / ipAddress / userAgent`. No global interceptor writes to it yet; add one in `apps/api/src/common/interceptors/audit.interceptor.ts` when you need it.

## Common patterns

### CUIDs everywhere

All primary keys are `cuid()` strings. No serial integers. This means safe to expose in URLs and merge across databases.

### BigInt for money

Currency amounts are `BigInt` (minor units). When sending to the client, coerce to `Number` (safe under 2^53 paise = ~₹90 quadrillion).

### JSONB for AI payloads

`AIJob.inputJson` and `outputJson` are `Json?`. Always JSONB in Postgres. Don't try to type these at the Prisma level — they vary per provider.

### Soft delete strategy

Currently **none** — everything cascades on `onDelete: Cascade`. If you need soft-delete, add `deletedAt DateTime?` + a Prisma extension to filter in queries.

## Migrations

```bash
yarn db:migrate              # dev: prompts for migration name, applies
yarn db:migrate:prod         # CI: applies only, no prompt
yarn db:studio               # browse data
yarn db:generate             # regenerate Prisma client after schema edit
```

Migration files live in `apps/api/src/prisma/migrations/`. **Don't edit applied migrations** — add a new one.
