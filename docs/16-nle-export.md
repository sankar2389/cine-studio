# 16 — NLE export

Emit an editable timeline for downstream NLEs (Final Cut, DaVinci Resolve, Premiere, CapCut) so you don't need to build a timeline editor in-app.

## Why

A stitched MP4 isn't an edit — it's a preview. Real users want to color-grade, re-arrange, add transitions, mix audio. Building all of that into Cine Studio is wasted effort (DaVinci and CapCut already exist and are free). Punting to them via an industry-standard project file is the move.

Borrowed from ArcReel's `jianying_draft_service.py`.

## Supported formats

| Format             | Imports cleanly into                                        |
| ------------------ | ----------------------------------------------------------- |
| **FCPXML 1.10**    | Final Cut Pro X, DaVinci Resolve, Premiere (via Pro Import) |
| **CAPCUT_JSON**    | CapCut / Jianying (best-effort; may need re-link on import) |
| **EDL** (CMX 3600) | Universally accepted — most NLEs as a fallback              |

FCPXML is the highest-fidelity option. EDL is the ugliest but works everywhere.

## What gets exported

For each Scene → Shot (ordered):

1. **Video lane**: the shot's selected `VideoClip`, fallback to the first SUCCEEDED variant. URL → MinIO direct link.
2. **Audio lanes**: all SUCCEEDED `AudioClip`s, laid sequentially starting at offset 0.

No transitions, no colour LUTs, no titles. Cuts-only timeline that the NLE then takes over.

## Data model

```prisma
enum NleExportFormat { FCPXML CAPCUT_JSON EDL }

model NleExport {
  projectId   String
  format      NleExportFormat
  fileUrl     String?         // MinIO URL
  fileSize    Int?
  clipCount   Int?
  audioCount  Int?
  totalDurSec Float?
  errorMessage String?
  createdAt   DateTime
}
```

Every export is preserved — users can re-download old ones.

## API

```http
POST /api/projects/:pid/exports        body: { format: "FCPXML" | "CAPCUT_JSON" | "EDL" }
GET  /api/projects/:pid/exports
```

Response from POST:

```json
{
  "id": "cmpq…",
  "projectId": "cmpq…",
  "format": "FCPXML",
  "fileUrl": "http://minio.../cine-studio/.../my-film.fcpxml",
  "downloadUrl": "http://minio.../cine-studio/.../my-film.fcpxml",
  "fileSize": 4280,
  "clipCount": 12,
  "audioCount": 4,
  "totalDurSec": 67.5
}
```

## Web UI

[Shoot → Export (NLE)](<../apps/web/app/(app)/projects/[slug]/shoot/export/page.tsx>) — three big cards (one per format) + a list of past exports. Clicking a format generates immediately, then opens the file URL in a new tab.

## FCPXML structure

```xml
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat1080p24" frameDuration="1/24s" width="1920" height="1080"/>
    <asset id="v0" name="S1_Sh1" src="https://minio/..." hasVideo="1" .../>
    <asset id="a0" name="DIALOGUE" src="https://minio/..." hasAudio="1" .../>
    ...
  </resources>
  <library>
    <event name="My Film">
      <project name="My Film">
        <sequence format="r1" duration="67.5/1s" tcStart="0s" tcFormat="NDF">
          <spine>
            <asset-clip name="S1_Sh1" offset="0/1s" ref="v0" duration="5/1s" lane="0"/>
            <asset-clip name="DIALOGUE" offset="0/1s" ref="a0" duration="3/1s" lane="-1"/>
            ...
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
```

- Frame rate hard-coded to 24fps (matches our ffmpeg stitcher).
- `conform-rate` not set, so the NLE will conform clips on import. Acceptable for previs.
- Video clips on `lane="0"`, audio on `lane="-1"` (FCPXML convention).

## CapCut draft

CapCut's `.draft` format is not public. We emit a simplified JSON envelope that matches the structure ArcReel reverse-engineered:

```json
{
  "version": 1,
  "title": "My Film",
  "fps": 24,
  "tracks": {
    "video": [
      {
        "id": "v_0",
        "type": "video",
        "material_id": "m_v_0",
        "source": "...",
        "scene": "1",
        "shot": "1",
        "track_start_us": 0,
        "duration_us": 5000000
      }
    ],
    "audio": [
      {
        "id": "a_0",
        "type": "audio",
        "material_id": "m_a_0",
        "source": "...",
        "kind": "DIALOGUE",
        "track_start_us": 0,
        "duration_us": 3000000
      }
    ]
  },
  "generator": "cine-studio",
  "notes": "Best-effort CapCut draft. May require re-linking media on import."
}
```

May need re-linking on import. Treat this as a starting point, not a finished cut.

## EDL

Standard CMX 3600 with `FCM: NON-DROP FRAME`:

```
TITLE: My Film
FCM: NON-DROP FRAME

001  S1_Sh1   V     C        00:00:00:00 00:00:05:00 00:00:00:00 00:00:05:00
* FROM CLIP NAME: https://minio/.../shot-1.mp4
002  S1_Sh2   V     C        00:00:00:00 00:00:04:00 00:00:05:00 00:00:09:00
* FROM CLIP NAME: https://minio/.../shot-2.mp4
```

No audio in EDL (CMX 3600 doesn't standardise it well). Use FCPXML if you need audio.

## Limitations

- **Frame rate** is fixed at 24fps. If your project is 30/60/120, the NLE will conform on import (slight pitch/duration shift). A `projectFps` setting at project level would fix this.
- **Audio sync** — clips are laid sequentially starting at 0. You'll need to slide them in the NLE.
- **No transitions, color, titles** — pure cuts. Add those in the NLE.
- **No re-link UX** — if MinIO URLs aren't reachable from your edit machine (e.g. you're working offline), you'll get "Media offline" in the NLE. Future: pre-bundle the export as a ZIP with MP4s + the XML.
- **CapCut format is best-effort** — Bytedance does not publish the schema. Test before relying on it.

## Roadmap

- Project-level fps setting
- Bundled ZIP export (XML + media)
- Add transitions: smart fade-ins between scene boundaries
- "Round-trip" — re-import an edited NLE file to mark which shots were used
- Premiere XML (`.prproj`) — distinct from FCPXML; matters for Premiere-heavy users
