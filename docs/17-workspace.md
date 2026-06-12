# 17 — Workspace (three-pane editor)

A single-route power-user view that replaces the 4-page click-through with persistent side-by-side panels. Borrowed from moyin-creator's panels layout.

## When to use it

| Use case                                                                           | Page to use                                                                                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Linear pre-production walkthrough (first-time user)                                | The standard `/visualize/shots`, `/visualize/storyboards`, `/visualize/videos`, `/visualize/audio` routes |
| Iterating on a single shot — boards, video, audio, prompt — without losing context | `/projects/:slug/workspace`                                                                               |

The Workspace is opt-in; the existing routes still exist and still work.

## Layout

```
┌────────┬──────────┬───────────────────────────┐
│ Scenes │  Shots   │   Detail (tabbed)         │
│        │          │                           │
│   1    │  ▣  1    │  [Board] Video Audio Prompt│
│   2    │  ▢  2    │                           │
│ ▶ 3    │  ▢  3    │   ┌──────────────────┐    │
│   4    │          │   │                  │    │
│   5    │          │   │   selected board │    │
│   6    │          │   │                  │    │
│        │          │   └──────────────────┘    │
│        │          │   ▤▤▤▤▤  variant strip    │
│        │          │   [provider/model/n]      │
│        │          │   [Generate] ₹13.44       │
└────────┴──────────┴───────────────────────────┘
   15%        22%              63%
```

Drag the borders between panes to resize (handled by `react-resizable-panels`). The Detail pane defaults to 63% width and has four tabs:

- **Board** — selected storyboard, variant strip with click-to-promote, provider/model dropdown, cost preflight, "New variant" button
- **Video** — selected video clip with `<video controls>`, provider/model/duration, Higgsfield camera preset (when applicable), cost preflight
- **Audio** — shot-scoped audio clips (dialogue/voiceover/SFX) with inline `<audio controls>`, voice picker, cost preflight
- **Prompt** — the compiled prompt for the current shot (the same JSON returned by `cs_preview_storyboard_prompt` in the MCP server). Each of the 5 layers shown separately, plus the final concatenated prompt and the reference images.

## URL state

Selection lives in query params so the view is deep-linkable and survives refresh:

```
/projects/my-film/workspace?sceneId=cmpq…&shotId=cmpq…&tab=board
```

When you arrive without params, the workspace picks the first scene's first shot. The Board tab is the default.

## Auto-refresh

The middle pane (Shots) refetches every 3 seconds **only while any storyboard or video clip is `PENDING`/`RUNNING`**. When everything is terminal, polling stops — no busy-work.

## Implementation

[`apps/web/app/(app)/projects/[slug]/workspace/page.tsx`](<../apps/web/app/(app)/projects/[slug]/workspace/page.tsx>). A single ~500-line file with four colocated sub-components (`ScenesPane`, `ShotsPane`, `DetailPane`, plus the four tab bodies). Stayed in one file deliberately — the panes share a lot of selection state and splitting would mean prop-drilling everything.

`PanelGroup` + `Panel` + `PanelResizeHandle` from `react-resizable-panels` handle the drag-to-resize. The handle is styled as a 1px vertical divider that gets the primary colour on hover.

## Limitations

- **No keyboard shortcuts** — `j`/`k` between scenes, `n`/`p` between shots, `1234` between tabs would feel great. Not built yet.
- **No drag-to-reorder** — scenes and shots are read-only here.
- **No multi-select** — can't bulk-generate boards for "all shots in scene 3" from this view. (You can from the standard Storyboards page.)
- **No "Freedom" panel** — moyin has one for prompt experimentation outside the project graph. Punted for now; the Prompt tab partially covers this.
- **The Audio tab is shot-scoped only** — scene-wide music isn't surfaced. Use `/visualize/audio` for that.

## Why a separate page, not replace

The standard routes are the canonical, documentation-friendly path. New users land on them via the sidebar and get a clear "1 → 2 → 3" linear feel. The Workspace is what you reach for after you've done it once and want speed.

Long-term, when the Workspace is feature-complete (keyboard nav, drag-reorder, multi-select), it'd be reasonable to make it the default Visualize landing page. Not yet.
