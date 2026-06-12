# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **ComfyUI provider** — 21st AI provider, self-hosted GPU, $0/image. Ships 4 workflow templates (SDXL, Flux Schnell, Flux Dev, Flux PuLID with face lock). [docs/20-comfyui.md](docs/20-comfyui.md)
- **WYSIWYG screenplay editor** — Lexical-based, 6 element types with Tab cycle, INT./EXT. auto-detection, Fountain round-trip, autosave, scene navigator, optional paper-mode (sepia, scoped to editor). [docs/19-screenplay-editor.md](docs/19-screenplay-editor.md)
- **MCP server** — `apps/mcp/`, stdio transport, 29 tools + 4 resource URIs per project. Drives the platform from Claude Code / Cursor. [docs/18-mcp-server.md](docs/18-mcp-server.md)
- **Workspace view** — single-route 3-pane editor (`/projects/:slug/workspace`) with resizable Scenes / Shots / Detail panes; Detail has Board / Video / Audio / Prompt tabs. URL-state for deep-linking. [docs/17-workspace.md](docs/17-workspace.md)
- **NLE export** — FCPXML 1.10, CapCut JSON, EDL (CMX 3600). [docs/16-nle-export.md](docs/16-nle-export.md)
- **Audio stage** — voiceover/dialogue/music/SFX/ambient. ElevenLabs wired; Suno / Mubert catalog-stubbed. [docs/15-audio.md](docs/15-audio.md)
- **Workflow gates** — derived state machine, "Continue →" hint in the sidebar. [docs/14-workflow-gates.md](docs/14-workflow-gates.md)
- **Cost estimation** — preflight USD/INR pill on every Generate button; per-project usage tally in Settings. [docs/13-cost-estimation.md](docs/13-cost-estimation.md)
- **Character Bible** — structured face/wardrobe/props/lighting/style/voice slots, fed into the prompt compiler. [docs/12-character-bible.md](docs/12-character-bible.md)
- **Layered prompt compiler** — replaces the one-shot prompt builder. 5 named layers (subject / action / environment / cinematography / style) with a preview endpoint. Same shape used by the storyboard "Prompt" tab in the workspace.
- **Storyboard / video / audio versioning** — every regenerate creates a new variant; UI exposes a variant strip with promote/revert.
- **Interstellar sample project** — `samples/screenplays/Interstellar.pdf` (367 scenes), seeded with 10 contacts, 7 locations, 5 tasks. Loaded via the **Load Interstellar sample** button on the Projects page or `POST /api/demos/interstellar/load`.
- **Import flow** — PDF (pdf-parse), FDX (fast-xml-parser), Fountain, TXT screenplay imports; CSV shot list import. [docs/11-imports.md](docs/11-imports.md)
- **WYSIWYG paper-mode** — sepia parchment overlay scoped to the editor canvas only.
- **Light / Dark global themes** — sidebar segmented control. Sepia removed from global picker (reserved for editor paper mode).
- **Back button** in a sticky header strip on every non-top-level page.
- **Delete project** from both the project dashboard and the projects list (cards' trash icon on hover).
- **`POST /projects/cleanup-orphans`** — sweep stranded tasks/contacts/media from old SetNull deletes.

### Changed

- `react-resizable-panels` pinned to **v2.1.7** — v4 broke initial `defaultSize` handling for the workspace.
- API body limit bumped to **20 MB** so the WYSIWYG editor can save full features (Interstellar text rendered ~250 KB).
- AI errors surface as **HTTP 400** with `code: AI_PROVIDER_NOT_CONFIGURED` + an `envVar` hint instead of opaque 500s.
- All `:projectId` route params accept either CUID or slug via a global `ResolveProjectIdPipe` — 12 controllers, 22 endpoints. Web URLs use slugs; the API doesn't care.
- `ProjectService.remove` now cascade-deletes the project's tasks / contacts / media in a transaction before dropping the project (the Prisma FKs were `onDelete: SetNull`).
- Light-mode text colors bulk-fixed across 20+ files — `text-(color)-(200|300|400)` → `text-(color)-(700|800) dark:text-(color)-(same)`.
- Provider dropdowns no longer disable un-configured providers — users can still pick them to inspect model lists.
- Screenplay parser hardened for StudioBinder PDF exports: bare `INT.` / `EXT.` sluglines, stitched fragments (`1 E` + `1 XT.` → `1 EXT.`), location inference from the next non-blank line, conservative time-of-day extraction.
- Postgres NUL-byte (`0x00`) stripping in the PDF/Fountain/FDX import pipeline.

### Fixed

- Screenplay PDF import dropped scenes because Final Draft / StudioBinder PDFs prefix sluglines with scene numbers — regex anchor was breaking.
- WYSIWYG element-type selector jumping the caret to the bottom on every change (toolbar `<select>` was stealing the editor selection).
- Paper mode bleeding into the toolbar and scenes navigator — now scoped to the canvas div only.
- Workspace panels collapsing to near-zero width on first load (react-resizable-panels v4 issue, downgrade fixed).
- `Back` button overlapping page titles — moved from floating-fixed to a sticky header strip inside `<main>`.
- `favicon.ico` 404 — route handler in `app/favicon.ico/route.ts` serves the SVG.
- `useQuery(['project', slug])` 401-looping on the sidebar because the API was matching by CUID only — pipe now accepts either.
- AI provider stubs (8 of them) showing in catalog with broken submit calls — they're catalog-only until keys exist; UI marks them `(no key)`.

## Project history

This changelog starts with the **Tier 1 + Tier 2 + Tier 3** refactor described in the architecture brief. Prior commits — the initial scaffold, BullMQ pipeline, 17-provider AI registry — are unversioned scaffolding; see `git log` if you need the full archaeology.
