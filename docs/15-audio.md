# 15 — Audio (sound stage)

Voiceover, dialogue, music, SFX, and ambient — a new pre-stitching stage between video gen and NLE export.

## Why

Until now Cine Studio shipped silent MP4s. Real previs needs at least scratch VO + scratch music to communicate tone. The Audio stage adds that without forcing users into a separate DAW.

## Capabilities

| Kind      | Default provider | Default model          |
| --------- | ---------------- | ---------------------- |
| VOICEOVER | ElevenLabs       | eleven_multilingual_v2 |
| DIALOGUE  | ElevenLabs       | eleven_multilingual_v2 |
| MUSIC     | Suno (stub)      | chirp-v4               |
| SFX       | Mubert (stub)    | mubert-text-to-music   |
| AMBIENT   | Mubert (stub)    | mubert-loops           |

Only ElevenLabs is fully wired. Suno and Mubert are catalog stubs — their `generateAudio` methods don't exist yet; fill them in when you have keys (see [03-ai-providers.md](./03-ai-providers.md) for the recipe).

## Data model

```prisma
enum AudioKind {
  VOICEOVER   DIALOGUE   MUSIC   SFX   AMBIENT
}

model AudioClip {
  projectId       String
  sceneId         String?           // optional — for scene-bound music
  shotId          String?           // optional — for shot-bound SFX
  characterId     String?           // optional — for dialogue
  kind            AudioKind
  text            String?           // for TTS
  prompt          String?           // for music/SFX
  audioUrl        String?
  durationSec     Float?
  isSelected      Boolean
  variantIndex    Int
  voiceId         String?           // ElevenLabs voice id
  providerId      String
  modelKey        String
  status          GenerationStatus
  costUsd         Float?
  jobId           String?           // → AIJob
}
```

Versioning works the same as storyboards: regenerating creates a new row with `variantIndex+1`, never overwrites.

## Flow

[`AudioService.generate()`](../apps/api/src/modules/audio/audio.service.ts):

1. Resolve `voiceId` from request → character bible → character.voiceId (fallback chain)
2. Upsert `AIProvider` row
3. Compute next `variantIndex` for the same (kind, scene, shot, character) combo
4. Create `AIJob(PENDING)` + `AudioClip(PENDING)` rows
5. Call `provider.generateAudio({ text, voiceId, ... })`
6. **Sync providers** (ElevenLabs returns audio bytes inline as `data:audio/mpeg;base64,…`):
   - Decode the data URL
   - Upload to MinIO via `MediaService.upload({ kind: AUDIO, ... })`
   - Update `AudioClip.audioUrl` + mark SUCCEEDED
7. **Async providers** (Suno/Mubert when wired): persist `externalJobId`, enqueue polling à la storyboard/video

## API

```http
GET  /api/projects/:pid/audio?kind=VOICEOVER
POST /api/projects/:pid/audio/generate
POST /api/projects/:pid/audio/:id/select
GET  /api/projects/:pid/audio/voices/elevenlabs
```

Generate body:

```json
{
  "kind": "DIALOGUE",
  "text": "I never thought it would end like this.",
  "providerKey": "elevenlabs",
  "modelKey": "eleven_multilingual_v2",
  "characterId": "cmpq…", // optional — pulls voice from character
  "voiceId": "21m00Tcm4TlvDq8ikWAM", // optional — overrides character
  "shotId": "cmpq…" // optional — binds to a shot
}
```

For music:

```json
{
  "kind": "MUSIC",
  "prompt": "pensive piano with subtle strings, 70 BPM, sparse",
  "providerKey": "suno",
  "modelKey": "chirp-v4",
  "durationSec": 30,
  "sceneId": "cmpq…"
}
```

## Web UI

[Visualize → Audio](<../apps/web/app/(app)/projects/[slug]/visualize/audio/page.tsx>) — tabbed by kind:

- **Voiceover / Dialogue** — text input, voice picker (populated live from ElevenLabs API), optional character + scene scoping
- **Music / SFX / Ambient** — prompt input, duration slider

Live polling (3s) while any clip is `PENDING`/`RUNNING`. Generated clips have inline `<audio controls>` for preview, plus a "Use" button that marks the variant `isSelected: true`.

Cost preflight shown before generation (based on character count for TTS, duration for music).

## NLE export integration

The [NLE exporter](./16-nle-export.md) automatically picks up SUCCEEDED `AudioClip`s and lays them on parallel audio lanes in FCPXML/CapCut/EDL output. No extra step.

## Tradeoffs

- **No timeline alignment yet** — audio clips are laid sequentially starting at offset 0. You'll align in the NLE. A future "snap voiceover to shot N" UI is straightforward.
- **No dialogue parsing from screenplay** — we don't yet auto-extract `CHARACTER: "line"` patterns into pre-filled DIALOGUE entries. The Fountain parser already finds them; one more service to flush them into `AudioClip` rows.
- **No emotion / direction tags** — ElevenLabs v3 supports `<break>` and emotion cues; not surfaced in the UI yet.
- **No music sync** — you'd want music length to match scene previs length. We pass `durationSec` but don't validate against the matching scene's total clip length.
