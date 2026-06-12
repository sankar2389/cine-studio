# 04 — Workflow walkthrough

End-to-end tour: from a blank account to a stitched scene previs MP4 and a PDF call sheet.

> Prerequisites: API + web running, `.env` has `ANTHROPIC_API_KEY` + `FAL_KEY` (or your provider of choice). See [10-development.md](./10-development.md) to get there.

## 0. Sign in

Visit <http://localhost:3000/login>. The form is pre-filled with the seeded admin account:

- `admin@cinestudio.dev` / `Test@1234`

The login posts to `POST /api/auth/login`, gets `{ accessToken, refreshToken, user }`, stashes the tokens in `localStorage` under the `cs.*` keys, and redirects to `/`.

**What happens server-side**: bcrypt-compare the password, write `lastLoginAt`, mint a JWT (signed with `JWT_SECRET`, default 7d), mint a refresh token (48 random bytes → SHA-256 → store the hash, return the raw), return both.

## 1. Create a project

Click **New project** → fill in title + type → submit.

`POST /api/projects` with body `{ title, type, logline }`. The service slugifies the title and dedupes (`untitled-2`, `untitled-3`, …), creates the `Project`, and auto-adds the creator as a `ProjectMember(role: OWNER)`.

You land on `/projects/<slug>` — a dashboard with one card per pipeline stage and live counts (scenes/shots/storyboards/clips).

## 2. Write — paste the screenplay

Sidebar **→ Write → Screenplays**.

Paste Fountain-formatted text or plain prose with `INT./EXT.` sluglines:

```
INT. COFFEE SHOP - DAY

A quiet corner. ANA, 28, types furiously.

ANA
(under her breath)
Finally.

EXT. STREET - NIGHT

Rain. Headlights smear past. JOSH, 30s, stands under an awning.
```

Hit **Save & parse**.

**What happens**:

1. `POST /api/projects/:projectId/screenplays` → `ScreenplayService.create()` writes the `Screenplay` row.
2. Calls `parseAndPersist()` synchronously (it's fast).
3. The Fountain parser ([`fountain-parser.ts`](../apps/api/src/modules/screenplay/fountain-parser.ts)) regex-matches `^(INT|EXT|INT/EXT)\.?\s+(LOCATION)\s+[-—–]\s+(TIME)$` and splits the body at each match.
4. For each scene it derives `intExt` (INT/EXT/INT_EXT), `locationLabel` (uppercased), `timeOfDay` (DAY/NIGHT/CONTINUOUS/…), and the full content body.
5. Bulk-inserts `Scene` rows via `createMany` with `orderIndex = idx` and `sceneNumber = "${idx+1}"`.

PDF/FDX uploads aren't wired yet — when added, the controller would extract text with `pdf-parse` / FDX XML and pass the resulting plaintext to the same parser.

## 3. Breakdown — let Claude read every scene

Sidebar **→ Breakdown → Script Breakdowns**.

Click **Run AI extraction**.

**What happens**:

1. `POST /api/projects/:projectId/breakdown/extract` → `BreakdownService.extractForProject()`.
2. Loads all scenes ordered by `orderIndex`.
3. Batches scenes 8 at a time (token-efficient) and asks Claude:
   - For each scene, extract characters with descriptions
   - All breakdown elements categorized as PROPS, WARDROBE, VEHICLES, ANIMALS, SET_DRESSING, SPECIAL_EFFECTS, VISUAL_EFFECTS, WEAPONS, STUNTS, EXTRAS, MAKEUP, HAIR, GREENERY, SOUND_EFFECTS, MUSIC, CAMERA, LIGHTING, GRIP, OTHER
   - A one-line summary
   - An estimated duration in seconds
   - Return as strict JSON
4. Parses the response, then for each scene:
   - `character.upsert({ projectId_name })` — name is the natural key
   - `breakdownElement.upsert({ projectId_category_name })`
   - `sceneBreakdown.upsert({ sceneId_elementId, quantity })`
   - Writes the AI summary back to `Scene.summary`

After ~30 seconds, the page refreshes with the populated breakdown — left column lists characters, right column lists elements by category.

**Provider choice**: defaults to `anthropic` + `claude-sonnet-4-6`, but you can pass `{ providerKey: 'openai' }` to use GPT instead.

## 4. Visualize — generate the shot list

Sidebar **→ Visualize → Shot Lists**.

Click **Generate** on a scene.

**What happens**:

1. `POST /api/projects/:projectId/shots/scene/:sceneId/generate` → `ShotService.generateForScene()`.
2. Loads the scene + its breakdown + all characters in the project.
3. Computes target shot count: `max(4, ceil(estimatedDurationSec / 8))` — so a 60s scene gets ~8 shots.
4. Asks Claude to act as a cinematographer with this prompt scaffold:
   > Output STRICT JSON. Use these enum values for `type` (EXTREME_WIDE…AERIAL), `angle` (EYE_LEVEL…OVER_HEAD), `movement` (STATIC…WHIP_PAN). Aim for N shots that cover the scene's beats. Include action and dialogue cues.
5. Deletes any existing shots for the scene, then `createMany`s the new ones.

The page now shows N shot cards per scene with type/angle/lens/movement and description. Each shot is a row in `Shot` ready for storyboard generation.

## 5. Visualize — storyboard images

Sidebar **→ Visualize → Storyboards**.

Top of the page: pick the provider (default `fal`), the model (default `Flux 1.1 Pro`), the aspect ratio (default 16:9). Drop a character reference image and a style reference image — both are uploaded to MinIO via `POST /api/media/upload` and the returned URL is held in component state.

Click **Generate board** on any shot.

**What happens** (async via BullMQ — see [05-bullmq-pipeline.md](./05-bullmq-pipeline.md)):

1. `POST /api/projects/:projectId/storyboards/generate` → `StoryboardService.generate()`.
2. Builds the image prompt using `PromptBuilderService.buildImagePrompt()` — Claude composes a cinematographic paragraph from shot context + characters + style refs:
   > Wide shot, eye-level, 35mm lens. A quiet corner of a 1950s diner, late afternoon golden light filtering through venetian blinds. ANA, 28, athletic build with short black bob, types intently at a vintage typewriter. Warm tungsten practicals, soft film grain, Kodak Portra color grade. Composition centered with negative space framing the typewriter.
3. Creates `Storyboard` + `AIJob` rows in `PENDING`.
4. Enqueues `submit-storyboard` job to BullMQ.
5. Returns to client immediately.
6. **In the worker process** (same Node, different concurrency lane):
   - Picks up the job (concurrency=4)
   - Calls `provider.generateImage({ prompt, characterRefUrl, styleRefUrl, ... })`
   - If sync provider (e.g. OpenAI) and returns a URL → updates the row to SUCCEEDED with the image URL.
   - If async provider (fal/replicate) → persists the `externalJobId` and enqueues `poll-storyboard`.
7. **Poll job**:
   - Calls `provider.pollJob(externalJobId)`
   - If SUCCEEDED → writes the image URL, marks done.
   - If RUNNING → re-enqueues itself with longer delay (3s→5s→8s→13s→21s→30s, capped at 30s).
   - Hard cap of 60 attempts (~25 min ceiling).

**On the frontend**:

The storyboards page uses React Query with `refetchInterval: 3000` while any board is `PENDING`/`RUNNING`. The card shows a spinner with "Generating…" until status flips to `SUCCEEDED` and the image renders.

### Multiple variants

Pass `numVariants: 4` in the request to enqueue 4 parallel jobs for the same shot. Each gets a different `variantIndex`. The UI shows them as a horizontal carousel (TODO — currently shows the first or the selected one). Click "Select" on a variant to mark it `isSelected` — downstream video gen will use that one.

## 6. Visualize — image-to-video clips

Sidebar **→ Visualize → AI Videos**.

Top of the page: pick provider (default `fal`), model (default `Kling 2 Master`), duration (default 5s), aspect, and — if provider is Higgsfield — a camera preset (default `dolly_in`).

Click **Generate clip** on any shot.

**What happens**:

1. `POST /api/projects/:projectId/videos/generate` → `VideoService.generate()`.
2. Determines the start image:
   - Explicit `req.startImageUrl` wins
   - Otherwise the selected storyboard for that shot (`isSelected: true`)
   - Otherwise the first storyboard
3. Builds a motion prompt via `PromptBuilderService.buildVideoMotionPrompt()` — Claude composes a one-sentence camera+subject motion description.
4. Creates `VideoClip` + `AIJob` rows in `PENDING`.
5. Enqueues `submit-video` job to BullMQ (concurrency=2 — video is heavier than image).
6. Worker → provider → poll → done. Same pattern as storyboard.

When done, the card shows a `<video controls>` element with the generated clip.

### Higgsfield motion presets

Higgsfield is the most cinematic provider because of its **named camera presets**:

| Preset           | What it does                                       |
| ---------------- | -------------------------------------------------- |
| `bullet_time`    | Subject freezes, camera arcs around (Matrix-style) |
| `crash_zoom_in`  | Aggressive whip-zoom in                            |
| `vertigo`        | Dolly zoom (Hitchcock)                             |
| `arc_left/right` | 90° arc around subject                             |
| `dolly_in/out`   | Linear translation                                 |
| `crane_up/down`  | Vertical lift                                      |
| `whip_pan`       | Snap-pan transition                                |
| `fpv_drone`      | Aggressive moving drone                            |
| `orbit`          | 360° around subject                                |
| `parallax`       | Lateral track with depth                           |
| `snorricam`      | Body-mounted camera locked to subject              |
| `dutch_in`       | Roll-in while pushing in                           |
| `static`         | No camera move (let only the subject move)         |

The preset is passed to Higgsfield as the `motion` field. For other providers it's ignored (the picker is only shown when Higgsfield is selected).

### Picking the right model per shot

There's no universally "best" video model — pick per shot:

- **Performance-heavy shots** (dialogue, facial nuance): Kling 2 Master, Hailuo 02
- **Camera-led cinematic shots**: Higgsfield
- **Keyframe interpolation** (start frame → end frame): Luma Ray 2
- **High-motion action**: Runway Gen-3 Turbo, PixVerse v4
- **Anime / stylized**: Kling 1.6 Std with style ref
- **Short reels for social**: Pika 2.2 (snappy, 5s default)
- **Talking-head avatars**: HeyGen / Synthesia (when wired)

## 7. Visualize — stitch the scene previs

Sidebar **→ Visualize → AI Videos**.

Once 2+ clips for a scene are `SUCCEEDED`, the **Stitch scene previs (N)** button enables.

Click it.

**What happens**:

1. `POST /api/projects/:projectId/videos/scene/:sceneId/stitch` → enqueues `stitch-scene-previs`.
2. `StitchProcessor` (concurrency=1) loads the scene + its shots ordered by `orderIndex`, with only `SUCCEEDED` clips.
3. Creates a temp dir under `os.tmpdir()`.
4. Downloads each clip via `fetch()` and writes to `clip-000.mp4`, `clip-001.mp4`, etc. Reports progress 0→50%.
5. Writes a `concat.txt` listing: `file 'clip-000.mp4'` per line.
6. Spawns ffmpeg: `ffmpeg -y -f concat -safe 0 -i concat.txt -c copy scene-previs.mp4`.
7. Reads the output, uploads to MinIO as `MediaAsset(GENERATED_VIDEO)` with filename `scene-{N}-previs.mp4`.
8. Returns `{ mediaAssetId, url }`.
9. Cleans up the temp dir.

**Why `-c copy`?** All input clips have the same codec/container (whatever the provider returned). No re-encoding needed — concat is just stitching containers. ~50× faster than a full transcode. If you allow mixed providers/models in one scene, switch to `-c:v libx264 -c:a aac` to normalize.

The result appears in `/projects/:slug/plan/media` as a Media Library asset (TODO — currently only the URL is returned; surface it on the AI Videos page in a future update).

## 8. Shoot — call sheet draft + PDF

Sidebar **→ Shoot → Call Sheets**.

`POST /api/projects/:projectId/callsheets/draft` with `{ shootDay, shootDate, sceneIds }` creates a `CallSheet` with the listed scenes attached. Currently a thin scaffold — the AI enrichment (sunrise/sunset, weather, nearest hospital lookup) is left as a worker job for later.

Click **Export PDF** on a call sheet:

1. `POST /api/projects/:projectId/callsheets/:id/pdf` → `CallSheetPdfService.render()`.
2. Builds jsPDF doc A4 portrait.
3. Header: project title + shoot day + date + location + general call time.
4. Scene table via `jspdf-autotable`: scene #, INT/EXT, location, time, pages, cast.
5. Cast/crew table: name, role, phone, call time.
6. Notes block if present.
7. Upload to MinIO as `MediaAsset(DOCUMENT)`, save URL on `CallSheet.pdfUrl`.

The returned URL is publicly downloadable thanks to the MinIO bucket policy set in `MediaService.ensureBucket()`.

## What's NOT in this walkthrough (yet)

- **Lookbooks** — placeholder route, no UI/backend wired.
- **Sides** (per-shoot-day script extracts) — not built.
- **Stripboards** — not built.
- **Calendar view** — not built.
- **Sound design / TTS** — `AUDIO`/`TTS` capabilities are in the enum but no provider implements them.
- **Real-time collaboration** — single-user-per-project workflow today.

See the roadmap in [CLAUDE.md](../CLAUDE.md) for what's queued.
