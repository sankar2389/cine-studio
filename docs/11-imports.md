# 11 — Imports

Bringing data in from StudioBinder, Final Draft, Highland, Celtx, Fountain editors, or spreadsheets.

## What you can import today

| Source format                                          | What it produces                          | How                                                                                                                  |
| ------------------------------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **PDF**                                                | `Screenplay` + auto-split `Scene` rows    | `POST /api/projects/:pid/screenplays/import` (multipart) — `pdf-parse` extracts text → Fountain parser splits scenes |
| **FDX** (Final Draft XML, StudioBinder export)         | `Screenplay` + structured `Scene` rows    | same endpoint — `fast-xml-parser` walks `<Paragraph Type="Scene Heading">` flushes per scene                         |
| **Fountain** (`.fountain`)                             | `Screenplay` + `Scene` rows               | same endpoint — fed straight to the Fountain parser                                                                  |
| **TXT**                                                | `Screenplay` + `Scene` rows               | same endpoint — treated as plain Fountain (works if your slug lines use `INT./EXT.`)                                 |
| **CSV shot list** (StudioBinder, spreadsheet template) | `Shot` rows attached to existing `Scene`s | `POST /api/projects/:pid/shots/import` (multipart)                                                                   |

Format detection is **extension → mime → magic bytes** (`%PDF-` for PDFs, `<FinalDraft` for FDX). Wrong file extensions usually still work.

## About StudioBinder specifically

StudioBinder doesn't ship a proprietary `.sbx` format. Their exports are:

| StudioBinder export   | Map to                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------- |
| Screenplay → PDF      | drop into the screenplay drop zone — `pdf-parse` handles it                            |
| Screenplay → FDX      | drop into the same screenplay drop zone — preferred over PDF (structured, no OCR risk) |
| Screenplay → Fountain | drop in (just `.txt`-like)                                                             |
| Shot list → CSV       | drop into the Shot List page's "Import CSV" button                                     |
| Shot list → PDF       | not currently auto-imported — paste the CSV or re-export                               |
| Stripboard → PDF      | not auto-imported — scenes already come from the screenplay                            |
| Call sheet → PDF      | not auto-imported — Cine Studio drafts these from breakdown data                       |

(`.sbx` is **Scrivener's** backup format, not StudioBinder. If you have Scrivener `.sbx` files, the route is: open in Scrivener → File → Compile → Final Draft FDX → drop the FDX here. Doing direct `.sbx` ingestion would mean unzipping the Scrivener bundle and parsing its internal XML — viable but not built yet.)

## Screenplay upload UI

In a project, go to **Write → Screenplays**. The left panel is a drag-drop zone ([`apps/web/components/screenplay-upload.tsx`](../apps/web/components/screenplay-upload.tsx)) accepting `.pdf`, `.fdx`, `.fountain`, `.txt`.

```
┌─────────────────────────────────────┐
│  Import a file                       │
│  ┌───────────────────────────────┐  │
│  │   📄 Drag-drop or click       │  │
│  │      to import a screenplay   │  │
│  │   PDF · FDX · Fountain · TXT  │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

The component:

1. Reads the file
2. Builds a `multipart/form-data` POST to `/api/projects/:pid/screenplays/import`
3. Toasts the result with the parsed scene count
4. Invalidates the `screenplays` + `scenes` queries so the rest of the UI refreshes

Right panel is the existing paste-text editor — useful for quick rewrites.

## Server-side flow

1. **Multer** captures the upload in memory (`apps/api/src/modules/screenplay/screenplay.controller.ts`, max 50 MB)
2. **`ScreenplayService.importFromFile`** calls **`importScreenplay()`** (parsers/index.ts)
3. **`detectFormat()`** picks the parser by extension → mime → magic bytes
4. Parser-specific path:
   - **PDF** → `extractPdfText(buffer)` returns `{ text, pageCount }` → fed to `parseFountain(text)`
   - **FDX** → `parseFDX(xml)` walks the `<FinalDraft><Content><Paragraph>` tree, flushes on each `Type="Scene Heading"`, indents `Dialogue`/`Parenthetical` for readable storage
   - **Fountain / TXT** → straight to `parseFountain()`
5. **`persistScenes()`** writes the rows in one `createMany`, dedupes scene numbers against any existing scenes in the project so two screenplays can coexist

### Why FDX over PDF when both are available

| Format | Pro                                                                                      | Con                                                                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FDX    | Structured. Character cues, parentheticals, transitions preserved. No layout heuristics. | Some tools mangle inline formatting runs                                                                                                                 |
| PDF    | Universal export                                                                         | Text extraction is text-only; multi-column "production" PDFs (after stripboard layout) can scramble line order. Scanned PDFs return nothing (no OCR yet) |

Default to FDX whenever you have the option.

## CSV shot list — column matching

The CSV header is normalized (`Trim → lowercase → spaces to underscores`) then matched loosely. Both `Scene #` and `scene_number` and `sceneNumber` work for the same column.

Recognized headers (any one is enough per attribute):

| Attribute       | Headers accepted                                              |
| --------------- | ------------------------------------------------------------- |
| Scene           | `scene`, `scene_number`, `scenenumber`                        |
| Shot            | `shot`, `shot_number`, `shotnumber` (falls back to row index) |
| Shot type       | `type`, `shot_type`, `shottype`                               |
| Camera angle    | `angle`, `camera_angle`, `cameraangle`                        |
| Camera movement | `movement`, `camera_movement`, `cameramovement`               |
| Lens            | `lens`, `lens_mm`, `lensmm` (float, mm)                       |
| Description     | `description`, `desc`, then falls back to `action`            |
| Action          | `action`                                                      |
| Duration        | `duration`, `durationsec` (float, seconds)                    |
| Notes           | `notes`                                                       |

Values are matched to enum members with aliases — `WS`/`wide`/`WIDE` all become `WIDE`; `MS`/`medium`/`MEDIUM` → `MEDIUM`; `EYE`/`eyelevel` → `EYE_LEVEL`; `whip pan`/`whippan` → `WHIP_PAN`. The full alias tables are in [`shot-csv-import.service.ts`](../apps/api/src/modules/shot/shot-csv-import.service.ts).

**Important**: the CSV's `scene` column must match an existing `Scene.sceneNumber` in the project. Rows referencing unknown scene numbers are silently skipped (counted in the `skipped` return).

### Example StudioBinder-compatible CSV

```csv
scene,shot,type,angle,movement,lens,description
1,1,WS,EYE,STATIC,24,Wide establishing — Sam at counter
1,2,CU,HIGH,DOLLY,85,Close on coffee mug shaking
2,1,MS,EYE,HANDHELD,35,Sam walking to car
2,2,POV,LOW,STATIC,50,Sam's POV of the rain
```

The response:

```json
{ "imported": 4, "skipped": 0, "totalRows": 4 }
```

## What's not imported (yet)

- **Breakdown elements from a StudioBinder PDF** — the AI extraction already does this well from the screenplay text; importing the StudioBinder breakdown directly would mostly duplicate that work. Add it if you want to preserve human-curated decisions.
- **Locations** — no `.csv` importer wired. Trivial to add (`Location` is plain CRUD + `papaparse`).
- **Contacts** — same.
- **Call sheets** — Cine Studio drafts these locally; re-importing one from another tool is rarely the right move. Possible to add a PDF importer but extracting structured data from a call sheet PDF is fragile.
- **Scrivener `.sbx`** — would need an unzip + internal-XML walker. Workaround: Scrivener → Compile → FDX → drop here.
- **Highland 2 `.highland`** — these are essentially Fountain bundles. Open in Highland → Save As → Fountain → drop here.
- **Celtx `.celtx`** — Celtx Pro can export FDX. Use that path.

## API quick reference

```bash
# Screenplay import (PDF / FDX / Fountain / TXT)
curl -X POST http://localhost:4000/api/projects/$PID/screenplays/import \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@my-script.fdx" \
  -F "title=My Screenplay"
# → returns the Screenplay row with `scenes: [...]`

# Shot list CSV import
curl -X POST http://localhost:4000/api/projects/$PID/shots/import \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@shotlist.csv"
# → returns { imported, skipped, totalRows }
```

## Adding a new importer

The shape is consistent:

1. Add the dep (if any) in `package.json` + `yarn install --ignore-engines`
2. Drop a parser file in `apps/api/src/modules/<domain>/parsers/<name>.ts` returning a typed intermediate shape
3. Plug it into the domain `Service` (`importFromFile` style — multer hands you a `Buffer`)
4. Add an endpoint to the controller with `@UseInterceptors(FileInterceptor('file', { limits: { fileSize: ... } }))`
5. Add a typed helper to `apps/web/lib/api.ts`
6. Add a drop zone or button on the relevant page

The screenplay path is the canonical example — copy its shape for new types.

## Known sharp edges

- **PDF page count** is what `pdf-parse` reports — usually accurate, but multi-format PDFs (with embedded thumbnails) can over-count.
- **FDX with inline formatting** (italics, underlines) — we flatten to plain text. If you care about preserving formatting metadata, store the raw XML on `Screenplay.rawText` and refer to it for downstream layout.
- **CSV with quoted commas** — `papaparse` handles RFC 4180 properly; if your CSV came from Excel and has BOM-prefix issues, papaparse strips that too.
- **CSV referencing scenes by index (`1`, `2`, `3`) when scenes were dedupe-renumbered** — happens when you import two screenplays into the same project. Re-export the CSV using the post-import scene numbers (visible in the Shot List page header).
