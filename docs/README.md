# Cine Studio — Documentation

AI-native film & video pre-production platform. A StudioBinder-style 5-stage workflow (Write → Breakdown → Visualize → Plan → Shoot) reimagined around AI agents that handle screenplay parsing, breakdown extraction, shot-list proposal, storyboard image generation (with reference-image consistency), and image-to-video previs.

## Table of contents

| #   | Doc                                                      | Read it if…                                                        |
| --- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| 00  | [Overview](./00-overview.md)                             | …you want the elevator pitch and high-level positioning            |
| 01  | [Architecture](./01-architecture.md)                     | …you're laying out the system in your head                         |
| 02  | [Data model](./02-data-model.md)                         | …you're touching Prisma schema or any DB query                     |
| 03  | [AI providers](./03-ai-providers.md)                     | …you're adding a provider or filling a stub                        |
| 04  | [Workflow walkthrough](./04-workflow.md)                 | …you want a tour from screenplay upload to call sheet PDF          |
| 05  | [BullMQ pipeline](./05-bullmq-pipeline.md)               | …you're touching async generation or polling                       |
| 06  | [API reference](./06-api-reference.md)                   | …you need to call the API from a client                            |
| 07  | [Web app](./07-web-app.md)                               | …you're editing the Next.js frontend                               |
| 08  | [Desktop app](./08-desktop-app.md)                       | …you're touching the Electron wrapper                              |
| 09  | [Deployment](./09-deployment.md)                         | …you're putting this on a server                                   |
| 10  | [Development setup](./10-development.md)                 | …you just cloned the repo                                          |
| 11  | [Imports](./11-imports.md)                               | …you want to bring data in from StudioBinder / Final Draft / a CSV |
| 12  | [Character Bible](./12-character-bible.md)               | …you want consistent characters across shots                       |
| 13  | [Cost estimation](./13-cost-estimation.md)               | …you need a preflight estimate or usage tally                      |
| 14  | [Workflow gates](./14-workflow-gates.md)                 | …you want to add or change the workflow state machine              |
| 15  | [Audio (sound stage)](./15-audio.md)                     | …you want voiceover / music / SFX                                  |
| 16  | [NLE export](./16-nle-export.md)                         | …you want to finish the cut in DaVinci/Premiere/CapCut             |
| 17  | [Workspace (3-pane editor)](./17-workspace.md)           | …you want to iterate on a single shot fast                         |
| 18  | [MCP server](./18-mcp-server.md)                         | …you want to drive Cine Studio from Claude Code / Cursor           |
| 19  | [Screenplay editor (WYSIWYG)](./19-screenplay-editor.md) | …you want the Lexical-based screenplay editor explained            |
| 20  | [ComfyUI provider](./20-comfyui.md)                      | …you want zero-cost image gen on your own GPU                      |

## Quick links

- **Run it locally**: see [10-development.md](./10-development.md) — `yarn install → yarn docker:up → yarn db:migrate → yarn db:seed → yarn start`
- **Project root [CLAUDE.md](../CLAUDE.md)** — terse architectural summary aimed at AI assistants
- **Swagger** — once the API is running, full endpoint reference at <http://localhost:4000/api/docs>

## Demo accounts (after `yarn db:seed`)

| Email                   | Role     | Password  |
| ----------------------- | -------- | --------- |
| admin@cinestudio.dev    | OWNER    | Test@1234 |
| director@cinestudio.dev | DIRECTOR | Test@1234 |
