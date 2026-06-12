# 19 — Screenplay editor (WYSIWYG)

A real screenplay editor — Final Draft / StudioBinder style — built on [Lexical](https://lexical.dev/). Replaces the plain `<textarea>` we shipped originally.

## Why

The textarea worked but it didn't _look_ like a screenplay while you were typing. Real screenwriters expect:

- **Tab** cycles between element types (Action → Character → Dialogue → …)
- **Enter** picks the _contextually correct_ next type (after Character → Dialogue, after Dialogue → Action)
- **Sluglines auto-detect** as you type `INT.` / `EXT.`
- **Render in screenplay format** as you type — centered character names, indented dialogue, uppercase headings
- **Autosave** — never lose work to a tab close
- **Scene navigator** — jump between sluglines

## Six element types

| Type              | Layout                                               | When does Enter take you here?           | When does Tab take you here? |
| ----------------- | ---------------------------------------------------- | ---------------------------------------- | ---------------------------- |
| **Scene heading** | Bold, uppercase, left-aligned, primary-coloured rail | (You usually type it)                    | From Transition              |
| **Action**        | Default flow                                         | After Scene Heading; after Dialogue      | From Scene Heading           |
| **Character**     | Centred, uppercase                                   | (Tab from Action, then type)             | From Action                  |
| **Dialogue**      | Indented from left                                   | After Character; after Parenthetical     | From Parenthetical           |
| **Parenthetical** | Indented more, italic, muted                         | (Type `(` on a new line during dialogue) | From Dialogue                |
| **Transition**    | Right-aligned, uppercase                             | (FADE OUT., CUT TO:, etc.)               | From Character               |

## How auto-detection works

[`autodetect-plugin.tsx`](../apps/web/lib/screenplay-editor/autodetect-plugin.tsx) listens to every paragraph mutation via `editor.registerNodeTransform(ParagraphNode, …)`. When the text in a paragraph matches:

| Pattern                                            | Becomes           |
| -------------------------------------------------- | ----------------- |
| `^INT.` / `^EXT.` / `^INT/EXT` / `^I/E`            | **Scene Heading** |
| `^FADE OUT.`, `^CUT TO:`, `^DISSOLVE TO:`, `… TO:` | **Transition**    |
| `^\(.+\)$`                                         | **Parenthetical** |

The transform only _promotes_ (Action → SceneHeading); never demotes — so once you've decided a line is Action you don't accidentally lose it.

## Keyboard handling

[`keyboard-plugin.tsx`](../apps/web/lib/screenplay-editor/keyboard-plugin.tsx) registers high-priority command handlers for `KEY_TAB_COMMAND` and `KEY_ENTER_COMMAND`.

- **Tab** — cycles the current paragraph through the type ladder. Order in [`types.ts`](../apps/web/lib/screenplay-editor/types.ts) is `Action → Character → Dialogue → Parenthetical → Transition → SceneHeading → Action`.
- **Shift+Tab** — reverse cycle.
- **Enter** — context-aware next paragraph type from `NEXT_AFTER_ENTER`. Empty Character cue + Enter → demotes back to Action (Final Draft behaviour).
- **Shift+Enter** — soft break (default Lexical behaviour, lets you insert a line break within the same paragraph).

## Fountain round-trip

The Lexical editor state is **not** what's persisted. We serialize to **Fountain** plain text on save (and parse from Fountain on load) so the editor's content is portable to/from FDX, PDF imports, and the existing screenplay parser.

[`fountain-io.ts`](../apps/web/lib/screenplay-editor/fountain-io.ts) implements both directions:

- `parseFountain(text)` — text → `[{ type, text }]` array. State machine tracks "are we in a dialogue block" so `MIDDLE` lines under a character cue are recognised as dialogue.
- `editorStateToFountain(state)` — reads `$getRoot().getChildren()`, emits each as its Fountain form (uppercased sluglines, uppercased character cues, indented dialogue, `()` around parentheticals).
- `fountainToEditorState(text)` — returned to `LexicalComposer`'s `initialConfig.editorState` so opening an existing screenplay shows it formatted instantly.

## Persistence flow

```
Editor change ──► OnChangePlugin ──► debounce 1.5s ──► editorStateToFountain
                                                              │
                                                              ▼
                                              PATCH /api/projects/:pid/screenplays/:id
                                                              │
                                                              ▼
                                              ScreenplayService.updateContent
                                                  • write Screenplay.rawText
                                                  • bump Screenplay.version
                                                  • re-run parseAndPersist → scenes
                                                              │
                                                              ▼
                                                  Save status pill turns green
```

The toolbar's save indicator cycles `Ready → Saving… → Saved`. If the PATCH 4xx/5xxs the pill goes red with `Save failed`.

## Scene navigator

The right-edge sidebar in the editor is a live list of every Scene Heading in the editor state. Click one to scroll + place the caret there. Updates on every editor change via `registerUpdateListener`. Hidden on screens narrower than `lg`.

## What lives where

```
apps/web/
  lib/screenplay-editor/
    types.ts                   ELEMENT_TYPES, NEXT_AFTER_ENTER, NEXT_ON_TAB
    nodes.tsx                  6 ParagraphNode subclasses + helpers
    fountain-io.ts             parseFountain + editorStateToFountain
    keyboard-plugin.tsx        Tab + Enter handlers
    autodetect-plugin.tsx      Live type-promotion on input
    toolbar.tsx                Element picker, undo/redo, save status

  components/
    screenplay-editor.tsx      <ScreenplayEditor> — main composer + plugins

  app/(app)/projects/[slug]/write/screenplays/
    page.tsx                   List view (Peek + Edit + Delete buttons)
    [id]/edit/page.tsx         The editor route — dynamic-imports Lexical
```

The editor is `dynamic(..., { ssr: false })` imported so the ~70 KB Lexical bundle doesn't ship with the rest of the app. First-time visit to the edit route shows a brief spinner while it loads.

## API surface

```http
PATCH /api/projects/:projectId/screenplays/:id
Authorization: Bearer …
Content-Type: application/json

{
  "rawText": "INT. CAFÉ - DAY\n\n…",
  "title": "Optional title override",
  "reparse": true                          // default true
}
```

Returns the updated screenplay with re-derived scenes. `version` increments on each rawText change. If `reparse: false`, scenes are left untouched — useful for very frequent autosaves where you only want to re-parse on idle (currently always re-parses on every autosave; the flag is there for future "save every keystroke" mode).

## Styling

CSS classes live in [`apps/web/app/globals.css`](../apps/web/app/globals.css) under `.screenplay-editor .sp-*`. The visual rules:

- `.sp-scene-heading` — bold, uppercase, primary-coloured left rail
- `.sp-action` — default flow
- `.sp-character` — centered, uppercase, semibold, margin 22%
- `.sp-dialogue` — left margin 12%, right margin 22%
- `.sp-parenthetical` — left margin 18%, italic, muted
- `.sp-transition` — right-aligned, uppercase, semibold

Font is `font-mono` at 14px for that classic screenplay look. Adjust there if you want a different on-screen face.

## Limitations / roadmap

- **Dual dialogue** (two columns of simultaneous speech) — not supported. Rare enough to skip.
- **Synopses** (`= …`) and **section headers** (`# …`) — Fountain supports these for outline navigation; we ignore them on import and don't emit them. Would add value for long features.
- **Inline emphasis** (`*italic*`, `**bold**`, `_underline_`) — not rendered yet. Lexical handles it natively, just need to wire the `RichText` formatting commands.
- **Title page** (`Title:`, `Credit:`, `Author:`) — not parsed or rendered. Stored in the rawText so a downstream FDX export could pull it.
- **Page break previews** — we don't show "you've passed page 10" indicators. A future plugin could measure pixel height per page (~~ 55 lines).
- **Collaborative editing** — Lexical has Yjs integration but our backend isn't wired for it. Single-user-at-a-time for now.
- **No undo across reloads** — Lexical's history is in-memory; reloading the editor loses it. We rely on the version-bumped screenplay rows as a coarse history substitute (every save creates a new version row).

## Adding a new element type

If you ever need a 7th type (say `Lyric` for musicals or `Subheader` for outline breaks):

1. Add the key to `ELEMENT_TYPES` in [`types.ts`](../apps/web/lib/screenplay-editor/types.ts).
2. Add transitions to `NEXT_AFTER_ENTER` and `NEXT_ON_TAB`.
3. Create the node class in [`nodes.tsx`](../apps/web/lib/screenplay-editor/nodes.tsx) by calling `makeNode('your-type', 'your-css-class')`. Add it to `SCREENPLAY_NODES`.
4. Add the CSS rule in `globals.css` under `.screenplay-editor .sp-your-css-class`.
5. Add the Fountain serialization rule in `editorStateToFountain`.
6. (Optional) Add an auto-detect pattern in [`autodetect-plugin.tsx`](../apps/web/lib/screenplay-editor/autodetect-plugin.tsx).

No other files need to change — the toolbar dropdown auto-populates from `ELEMENT_TYPES`.
