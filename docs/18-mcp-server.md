# 18 — MCP server (drive Cine Studio from Claude Code / Cursor)

Cine Studio ships an [MCP](https://modelcontextprotocol.io/) server so any MCP client (Claude Code, Cursor, Claude Desktop) can call the platform as a set of typed tools. Borrowed from vibeframe.

## What you can do with it

```
Claude Code: I want to start a new short film about a barista who finds an old camera.
                                                                    │
                                                                    ▼
                                cs_create_project({ title: "...", type: "SHORT_FILM" })
                                cs_create_screenplay({ projectId, rawText: "INT. CAFÉ…" })
                                cs_get_project_state({ projectId }) → "BREAKDOWN, run AI extraction"
                                cs_run_breakdown({ projectId })
                                cs_list_scenes({ projectId })
                                cs_generate_shots({ projectId, sceneId: "..." })
                                cs_estimate_cost({ providerKey: "fal", modelKey: "fal-ai/flux-pro/v1.1", numImages: 1, numVariants: 3 })
                                cs_generate_storyboard({ projectId, shotId, numVariants: 3 })
                                ...
```

Claude can chain these — including the cost estimate before spending. The server returns plain JSON so the agent always has structured ground truth.

## Setup

### 1. Build the server

```bash
yarn build:mcp
```

Outputs to `dist/apps/mcp/main.js`.

For dev you can also run via ts-node:

```bash
yarn start:mcp
```

### 2. Register it with your MCP client

#### Claude Code (project-level)

Add to your project's `.mcp.json` (or `~/.claude/.mcp.json`):

```json
{
  "mcpServers": {
    "cine-studio": {
      "command": "node",
      "args": ["C:/Product/cine-studio/dist/apps/mcp/main.js"],
      "env": {
        "CINE_API_URL": "http://localhost:4000",
        "CINE_USER_EMAIL": "admin@cinestudio.dev",
        "CINE_USER_PASSWORD": "Test@1234"
      }
    }
  }
}
```

For prod (e.g. you have a remote API):

```json
"env": {
  "CINE_API_URL": "https://api.cinestudio.io",
  "CINE_API_TOKEN": "eyJhbGciOi…"
}
```

The token approach is preferred — long-lived JWT in env beats sending password to a sub-process every spawn.

#### Cursor

`Settings → Features → MCP → Add new MCP server`, same fields.

#### Claude Desktop

`Settings → Developer → Edit Config` → add the same JSON under `mcpServers`.

### 3. Restart your MCP client

Claude Code: `/mcp` to list connected servers. You should see `cine-studio` with `~25 tools`.

## Tools

All tools are prefixed `cs_` so they don't collide with other servers.

### Projects

| Tool                   | Purpose                           |
| ---------------------- | --------------------------------- |
| `cs_list_projects`     | List user's projects              |
| `cs_get_project`       | Get project by id or slug         |
| `cs_create_project`    | Create new project                |
| `cs_get_project_state` | Phase + gate ladder (what's next) |

### Screenplays & scenes

| Tool                   | Purpose                                           |
| ---------------------- | ------------------------------------------------- |
| `cs_list_screenplays`  | List screenplays in a project                     |
| `cs_create_screenplay` | Add screenplay from raw text — auto-parses scenes |
| `cs_list_scenes`       | List scenes                                       |
| `cs_get_scene`         | Scene with shots, storyboards, clips, breakdown   |

### Breakdown & Bible

| Tool                        | Purpose                                      |
| --------------------------- | -------------------------------------------- |
| `cs_get_breakdown`          | Characters + elements + per-scene tags       |
| `cs_run_breakdown`          | Claude extracts breakdown (sync, ~30s)       |
| `cs_list_characters`        | List characters                              |
| `cs_update_character_bible` | Replace structured face/wardrobe/style/voice |

### Shots, storyboards, videos

| Tool                           | Purpose                              |
| ------------------------------ | ------------------------------------ |
| `cs_list_shots`                | Per-project or per-scene             |
| `cs_generate_shots`            | Claude drafts shot list for a scene  |
| `cs_list_storyboards`          | Variants for a shot                  |
| `cs_preview_storyboard_prompt` | Show layered prompt without spending |
| `cs_generate_storyboard`       | Queue image gen (async)              |
| `cs_select_storyboard`         | Promote a variant                    |
| `cs_list_videos`               | Per project or per shot              |
| `cs_generate_video`            | Image-to-video (async)               |
| `cs_stitch_scene_previs`       | ffmpeg concat all clips in a scene   |

### Audio

| Tool                | Purpose                         |
| ------------------- | ------------------------------- |
| `cs_list_audio`     | Per project, filterable by kind |
| `cs_generate_audio` | TTS / music / SFX               |

### Cost & providers

| Tool                | Purpose                                 |
| ------------------- | --------------------------------------- |
| `cs_estimate_cost`  | Preflight USD + INR                     |
| `cs_get_usage`      | Project total + per-provider            |
| `cs_list_providers` | Provider catalog (filter by capability) |

### Export

| Tool               | Purpose                             |
| ------------------ | ----------------------------------- |
| `cs_list_exports`  | Past NLE exports                    |
| `cs_create_export` | Generate FCPXML / CapCut JSON / EDL |

### Jobs

| Tool         | Purpose                      |
| ------------ | ---------------------------- |
| `cs_get_job` | Poll a single AIJob's status |

## Resources

The server also exposes **resources** under the `cinestudio://` URI scheme. Resources are read-only and let an MCP client load context into its conversation without explicit tool calls.

| URI                                      | Content                      |
| ---------------------------------------- | ---------------------------- |
| `cinestudio://projects/:slug`            | Project metadata + counts    |
| `cinestudio://projects/:slug/screenplay` | Combined screenplay text     |
| `cinestudio://projects/:slug/breakdown`  | Characters + elements (JSON) |
| `cinestudio://projects/:slug/state`      | Current phase + gate ladder  |

Claude Code shows these in its `@` mention picker. Typing `@cinestudio://projects/my-film/screenplay` pastes the full screenplay text as conversation context.

## Architecture

```
┌──────────────────┐    stdio (JSON-RPC)    ┌──────────────────┐
│  Claude Code     │ ◄────────────────────► │  apps/mcp        │
│  (or Cursor,     │                        │  Stdio transport │
│  Claude Desktop) │                        └────────┬─────────┘
└──────────────────┘                                 │ HTTP
                                                     ▼
                                            ┌──────────────────┐
                                            │  apps/api        │
                                            │  NestJS :4000    │
                                            └──────────────────┘
```

The MCP server is a thin process that:

1. Auto-logs in on startup using env credentials (or accepts a pre-minted JWT)
2. Listens on stdio for JSON-RPC requests from the client
3. Routes `tools/list` and `tools/call` to the local tool registry
4. Routes `resources/list` and `resources/read` to the resource handlers
5. Forwards everything to the REST API as authenticated HTTP calls
6. Logs to stderr (stdout is reserved for protocol)

## Source files

| File                                                          | Purpose                          |
| ------------------------------------------------------------- | -------------------------------- |
| [`apps/mcp/src/main.ts`](../apps/mcp/src/main.ts)             | Bootstrap + handler registration |
| [`apps/mcp/src/api-client.ts`](../apps/mcp/src/api-client.ts) | HTTP client, auth, retry         |
| [`apps/mcp/src/tools.ts`](../apps/mcp/src/tools.ts)           | All ~25 tool definitions         |
| [`apps/mcp/src/resources.ts`](../apps/mcp/src/resources.ts)   | Resource URIs + readers          |

## Limitations

- **Single-user-per-process** — stdio transport means each MCP client connection has its own server process. Fine for desktop; for a multi-tenant SaaS deployment, use the HTTP/SSE transport instead.
- **No streaming** — async generations return their initial response; the client must poll `cs_get_job` for status. The server doesn't push job-completion notifications today.
- **No file upload tool** — current tools cover text-based screenplay creation but not PDF/FDX upload (would need multipart support). Workaround: upload via the web UI, then drive the rest from MCP.
- **Resources scale linearly with project count** — for a power user with 50 projects, the resource list has 200 entries. Add a pagination knob if this becomes annoying.
- **No tool descriptions in the cost catalog** — `cs_list_providers` returns the catalog but no human-readable "this model is good for X" hints. The agent has to know which model to pick. Adding a `recommendations` field to each model in the catalog would help.

## Adding a new tool

1. Edit [`apps/mcp/src/tools.ts`](../apps/mcp/src/tools.ts)
2. Add an entry to the `buildTools()` array:
   ```ts
   {
     name: 'cs_my_thing',
     title: 'My new thing',
     description: 'What it does. Be specific — the agent reads this to decide when to call you.',
     inputSchema: {
       type: 'object',
       required: ['projectId'],
       properties: { projectId: { type: 'string' } },
     },
     handler: async ({ projectId }, api) => api.get(`/api/projects/${projectId}/my-thing`),
   },
   ```
3. Rebuild: `yarn build:mcp`
4. Restart your MCP client to reload the server

No protocol changes needed — the tool list is sent fresh on every `tools/list` call.
