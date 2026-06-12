# 06 — API reference

Concise list of every endpoint. For request/response shapes, the canonical reference is **Swagger** at <http://localhost:4000/api/docs> once the API is running — it's generated from `@ApiTags`, `@ApiBearerAuth`, and DTO decorators.

## Auth (`/auth`) — public

| Method | Path             | Body                                | Returns                                         |
| ------ | ---------------- | ----------------------------------- | ----------------------------------------------- |
| POST   | `/auth/register` | `{ email, password (min 8), name }` | `{ accessToken, refreshToken, user }`           |
| POST   | `/auth/login`    | `{ email, password }`               | `{ accessToken, refreshToken, user }`           |
| POST   | `/auth/refresh`  | `{ refreshToken }`                  | `{ accessToken, refreshToken, user }` (rotates) |
| POST   | `/auth/logout`   | `{ refreshToken }`                  | `{ success: true }`                             |

All other endpoints require `Authorization: Bearer <accessToken>`.

## Projects (`/projects`)

| Method | Path            | Body / Query                                 | Notes                                                                                             |
| ------ | --------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/projects`     | —                                            | Returns projects the user owns or is a member of, with `_count` of scenes/shots/storyboards/clips |
| POST   | `/projects`     | `CreateProjectDto` (title, type, logline, …) | Auto-slugifies title with dedupe                                                                  |
| GET    | `/projects/:id` | —                                            | `:id` accepts either CUID or slug (via `getById`)                                                 |
| PATCH  | `/projects/:id` | `UpdateProjectDto`                           |                                                                                                   |
| DELETE | `/projects/:id` | —                                            | Only the owner can delete                                                                         |

## Screenplays (`/projects/:projectId/screenplays`)

| Method | Path                             | Body                                      | Notes                           |
| ------ | -------------------------------- | ----------------------------------------- | ------------------------------- |
| GET    | `/projects/:pid/screenplays`     | —                                         | Lists with scene counts         |
| POST   | `/projects/:pid/screenplays`     | `{ title, format?, rawText, sourceUrl? }` | Auto-parses scenes after create |
| GET    | `/projects/:pid/screenplays/:id` | —                                         | Includes scenes                 |

## Scenes (`/projects/:projectId/scenes`)

| Method | Path                        | Body                                           | Notes                                                |
| ------ | --------------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| GET    | `/projects/:pid/scenes`     | —                                              | Lists with `_count` of shots and breakdowns          |
| GET    | `/projects/:pid/scenes/:id` | —                                              | Includes shots, storyboards, video clips, breakdowns |
| PATCH  | `/projects/:pid/scenes/:id` | `{ content?, summary?, notes?, scriptColor? }` |                                                      |

## Breakdown (`/projects/:projectId/breakdown`)

| Method | Path                               | Body                          | Notes                                                                                          |
| ------ | ---------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/projects/:pid/breakdown`         | —                             | Returns `{ characters, elements, scenes }`                                                     |
| POST   | `/projects/:pid/breakdown/extract` | `{ providerKey?, modelKey? }` | Defaults to `anthropic` + `claude-sonnet-4-6`. Synchronous — takes ~30s for a 10-scene script. |

## Characters (`/projects/:projectId/characters`)

| Method | Path                            | Body                                                                                      | Notes |
| ------ | ------------------------------- | ----------------------------------------------------------------------------------------- | ----- |
| GET    | `/projects/:pid/characters`     | —                                                                                         |       |
| PATCH  | `/projects/:pid/characters/:id` | `{ description?, age?, gender?, arc?, visualRefUrl?, visualPromptSeed?, castContactId? }` |       |

## Shots (`/projects/:projectId/shots`)

| Method | Path                                           | Body / Query                                | Notes                                                                                                                        |
| ------ | ---------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/projects/:pid/shots?sceneId=...`             | —                                           | If `sceneId`, lists for one scene. Otherwise lists for whole project (ordered by `scene.orderIndex`, then `shot.orderIndex`) |
| POST   | `/projects/:pid/shots/scene/:sceneId/generate` | `{ providerKey?, modelKey?, targetShots? }` | Replaces any existing shots for the scene                                                                                    |

## Storyboards (`/projects/:projectId/storyboards`)

| Method | Path                                    | Body / Query                                                        | Notes                                                        |
| ------ | --------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| GET    | `/projects/:pid/storyboards?shotId=...` | —                                                                   | Lists boards for a shot, ordered by `variantIndex`           |
| POST   | `/projects/:pid/storyboards/generate`   | `GenerateRequest` (shotId + provider/model + ref images + variants) | Enqueues to BullMQ; returns immediately with rows in PENDING |
| POST   | `/projects/:pid/storyboards/:id/select` | —                                                                   | Sets `isSelected: true` on this board, false on siblings     |

`GenerateRequest`:

```ts
{
  shotId: string;
  providerKey?: string;          // default "fal"
  modelKey?: string;             // default fal-ai/flux-pro/v1.1
  numVariants?: number;          // default 1
  aspectRatio?: string;          // "16:9", "2.39:1", etc.
  width?: number;
  height?: number;
  referenceImageUrls?: string[];
  characterRefUrl?: string;
  styleRefUrl?: string;
  refStrength?: number;          // 0..1
  promptOverride?: string;       // skip the AI prompt builder
  negativePrompt?: string;
  seed?: number;
}
```

## Videos (`/projects/:projectId/videos`)

| Method | Path                                          | Body / Query           | Notes                                                       |
| ------ | --------------------------------------------- | ---------------------- | ----------------------------------------------------------- |
| GET    | `/projects/:pid/videos?shotId=...`            | —                      | If `shotId`, per-shot. Otherwise per-project.               |
| POST   | `/projects/:pid/videos/generate`              | `GenerateVideoRequest` | Enqueues to BullMQ                                          |
| POST   | `/projects/:pid/videos/scene/:sceneId/stitch` | —                      | Enqueues ffmpeg concat of all SUCCEEDED clips for the scene |

`GenerateVideoRequest`:

```ts
{
  shotId: string;
  storyboardId?: string;         // explicit start frame
  providerKey?: string;
  modelKey?: string;
  startImageUrl?: string;        // direct override
  endImageUrl?: string;          // for keyframe interpolation (Luma)
  motionPrompt?: string;         // skip AI motion builder
  cameraMovement?: string;       // Higgsfield preset
  durationSec?: number;
  fps?: number;
  aspectRatio?: string;
  width?: number;
  height?: number;
  referenceImageUrls?: string[];
  seed?: number;
}
```

## Locations (`/projects/:projectId/locations`)

| Method | Path                           | Body          | Notes |
| ------ | ------------------------------ | ------------- | ----- |
| GET    | `/projects/:pid/locations`     | —             |       |
| POST   | `/projects/:pid/locations`     | `LocationDto` |       |
| PATCH  | `/projects/:pid/locations/:id` | `LocationDto` |       |
| DELETE | `/projects/:pid/locations/:id` | —             |       |

## Contacts (`/contacts`) — note: not project-scoped

| Method | Path                      | Body / Query | Notes                                                      |
| ------ | ------------------------- | ------------ | ---------------------------------------------------------- |
| GET    | `/contacts?projectId=...` | —            | If `projectId`, filters; otherwise all the user's contacts |
| POST   | `/contacts`               | `ContactDto` |                                                            |
| PATCH  | `/contacts/:id`           | `ContactDto` |                                                            |
| DELETE | `/contacts/:id`           | —            |                                                            |

## Tasks (`/tasks`) — not project-scoped

| Method | Path                   | Body / Query | Notes |
| ------ | ---------------------- | ------------ | ----- |
| GET    | `/tasks?projectId=...` | —            |       |
| POST   | `/tasks`               | `TaskDto`    |       |
| PATCH  | `/tasks/:id`           | `TaskDto`    |       |
| DELETE | `/tasks/:id`           | —            |       |

## Call sheets (`/projects/:projectId/callsheets`)

| Method | Path                                | Body                                | Notes                                                          |
| ------ | ----------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| GET    | `/projects/:pid/callsheets`         | —                                   |                                                                |
| GET    | `/projects/:pid/callsheets/:id`     | —                                   | With scenes + contacts                                         |
| POST   | `/projects/:pid/callsheets`         | `CallSheetDto`                      | Manual                                                         |
| POST   | `/projects/:pid/callsheets/draft`   | `{ shootDay, shootDate, sceneIds }` | AI-drafted                                                     |
| PATCH  | `/projects/:pid/callsheets/:id`     | `CallSheetDto`                      |                                                                |
| POST   | `/projects/:pid/callsheets/:id/pdf` | —                                   | Renders PDF, uploads to MinIO, returns `{ url, mediaAssetId }` |

## Media (`/media`)

| Method | Path                            | Body / Query                                      | Notes                                            |
| ------ | ------------------------------- | ------------------------------------------------- | ------------------------------------------------ |
| GET    | `/media?projectId=...&kind=...` | —                                                 | Filters by project + `MediaKind`                 |
| POST   | `/media/upload`                 | `multipart/form-data` (file + projectId? + kind?) | Returns the created `MediaAsset` with public URL |

## AI providers (`/ai/providers`) — public

| Method | Path                             | Query | Notes                                                                                                                                  |
| ------ | -------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/ai/providers?capability=IMAGE` | —     | Returns the registry catalog. `isConfigured: false` means no API key in env. Models list is also filtered to the requested capability. |

## AI jobs (`/ai/jobs`)

| Method | Path                              | Body / Query | Notes                                                                                                                           |
| ------ | --------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/ai/jobs?projectId=...&kind=...` | —            | Last 100 jobs                                                                                                                   |
| GET    | `/ai/jobs/:id`                    | —            | Single job snapshot                                                                                                             |
| GET    | `/ai/jobs/:id/stream`             | —            | Server-Sent Events stream. **Public** (EventSource can't carry headers easily). Polls DB every 1.5s, closes on terminal status. |

## Health (`/health`) — public

| Method | Path      | Notes                                          |
| ------ | --------- | ---------------------------------------------- |
| GET    | `/health` | Returns `{ status: 'ok', service, timestamp }` |

## Standard responses

### Success

- `200 OK` — GET/PATCH/POST that returns data
- `201 Created` — POST that creates a resource (NestJS auto-sends this if you don't override)

### Errors

- `400 Bad Request` — validation failure (`class-validator`), or business logic error
- `401 Unauthorized` — missing/invalid JWT
- `403 Forbidden` — auth OK but role/permission fails
- `404 Not Found` — entity not found, OR entity exists but user has no access (we don't leak existence)
- `409 Conflict` — unique constraint violation (e.g. registering an existing email)
- `429 Too Many Requests` — throttler tripped (100 req/min default)
- `500 Internal Server Error` — uncaught exception, check API logs

Error body shape (NestJS default):

```json
{
  "statusCode": 400,
  "message": ["email must be an email"],
  "error": "Bad Request"
}
```

## Calling from JavaScript

The web app uses typed helpers in [`apps/web/lib/api.ts`](../apps/web/lib/api.ts). The minimal shape if you're building a separate client:

```ts
async function api(path, init = {}) {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = localStorage.getItem("cs.accessToken");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`http://localhost:4000/api${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json();
}
```

For SSE:

```ts
const es = new EventSource(`http://localhost:4000/api/ai/jobs/${jobId}/stream`);
es.onmessage = (e) => {
  const job = JSON.parse(e.data);
  // job.status, job.storyboard?.imageUrl, …
  if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(job.status)) es.close();
};
```

## Versioning

There is no `/v1/` prefix. **Don't add one yet** — at this stage you'll be making breaking changes routinely and a version namespace just becomes lying. Add it when you have a real external client whose breakages cost you.
