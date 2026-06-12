# 14 — Workflow gates

Derived state machine that tells the user "what's the next thing to do." Borrowed from codeywood's phase + gate model, simplified.

## Why

Our V0 sidebar was a flat list of pages. Users hit Storyboards and asked "wait, I haven't generated a shot list yet" — there was no signal. The Gate model surfaces a clear "phase + next action" in the sidebar with a one-click jump.

## Design choice — derived, not persisted

There's **no `ProjectState` table**. The state is computed on every read from existing tables (scene count, character count, selected board count, etc.). This means:

- No drift between "what the data says" and "what the state says"
- No migration needed when we add/remove gates
- A simple delete cascade keeps the state consistent

The tradeoff is a few extra `COUNT(*)` queries per snapshot. They're cheap on a single project; if it becomes a bottleneck, cache for 5 seconds.

## Phases

```
INITIALIZED → WRITING → BREAKDOWN → SHOT_LIST → STORYBOARDING → VIDEO_GEN → AUDIO → READY_TO_EXPORT → EXPORTED
```

Each phase corresponds to a sidebar group. The current phase is the first non-CLOSED gate.

## Gates

| Key           | Label                | CLOSED when             |
| ------------- | -------------------- | ----------------------- |
| `WRITE`       | Screenplay parsed    | ≥1 scene exists         |
| `BREAKDOWN`   | Breakdown extracted  | ≥5 (chars + elements)   |
| `SHOT_LIST`   | Shot list drafted    | shots ≥ max(3, scenes)  |
| `STORYBOARDS` | Storyboards selected | selected boards ≥ shots |
| `VIDEO`       | Video clips rendered | SUCCEEDED clips ≥ shots |
| `AUDIO`       | Audio added          | ≥1 SUCCEEDED audio clip |
| `EXPORT`      | NLE export           | ≥1 export created       |

Gates have three states:

- `OPEN` — current count is 0
- `PARTIAL` — partial progress (e.g. boards generated but not enough selected)
- `CLOSED` — required reached

## API

```http
GET /api/projects/:id/state
```

Returns:

```json
{
  "projectId": "cmpq…",
  "phase": "STORYBOARDING",
  "phaseProgress": 0.5,
  "phaseLabel": "STORYBOARDING",
  "nextActionLabel": "Generate & select a board per shot",
  "nextActionHref": "/projects/my-film/visualize/storyboards",
  "gates": [
    {
      "key": "WRITE",
      "label": "Screenplay parsed",
      "status": "CLOSED",
      "current": 12,
      "required": 1
    },
    {
      "key": "BREAKDOWN",
      "label": "Breakdown extracted",
      "status": "CLOSED",
      "current": 47,
      "required": 5
    },
    {
      "key": "SHOT_LIST",
      "label": "Shot list drafted",
      "status": "CLOSED",
      "current": 78,
      "required": 12
    },
    {
      "key": "STORYBOARDS",
      "label": "Storyboards selected",
      "status": "PARTIAL",
      "current": 39,
      "required": 78
    },
    {
      "key": "VIDEO",
      "label": "Video clips rendered",
      "status": "OPEN",
      "current": 0,
      "required": 78
    },
    {
      "key": "AUDIO",
      "label": "Audio added",
      "status": "OPEN",
      "current": 0,
      "required": 1
    },
    {
      "key": "EXPORT",
      "label": "NLE export",
      "status": "OPEN",
      "current": 0,
      "required": 1
    }
  ]
}
```

## Sidebar UI

[`<WorkflowState>`](../apps/web/components/sidebar.tsx) at the top of the project sidebar shows:

- **Phase label** (large) — current phase name
- **Next action hint** + **Continue →** link to the relevant page
- **Gate ladder** — one row per gate with status icon and `current/required` count

Refetches every 8 seconds while a project is open.

## Adding a new gate

Edit [`project-state.service.ts`](../apps/api/src/modules/project/project-state.service.ts):

1. Add a `prisma.foo.count(...)` to the `Promise.all`
2. Add a `gate(...)` line in the `gates` array
3. Update the `Phase` union if needed
4. Update the `nextActionHrefMap`

That's it. No DB migration, no frontend changes (the sidebar reads the gate list dynamically).

## What's intentionally not in here

- **Skipping gates** — gates are required, not advisory. If a user wants to skip audio they should set the threshold to 0 in the service, not add a "skip" button.
- **Gate ordering / parallelism** — current impl is strictly linear. Real workflows aren't (you can do audio while videos render). Leaving as-is for now; a `dependencies: ['VIDEO']` field on each gate would make it a DAG.
