# Contributing to Cine Studio

Thanks for thinking about contributing. Cine Studio is an AI-native film
pre-production platform; the README covers the elevator pitch, the `docs/`
directory covers everything else.

Before you dive in, please read this whole file once — it's short.

## Code of Conduct

By participating you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md).
Unfriendly behaviour gets you banned from the project. We have no patience for it.

## Ways to contribute

| Type               | How                                                                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Bug report         | Open an issue using the _Bug report_ template. Include repro steps and the API log line.                                                     |
| Feature request    | Open an issue using the _Feature request_ template. Explain the user problem before the proposed solution.                                   |
| Documentation fix  | PR direct against `docs/` — no issue needed.                                                                                                 |
| Provider adapter   | One file under `apps/api/src/modules/ai/providers/`. Follow the patterns in `fal.provider.ts` or `comfyui.provider.ts`.                      |
| Bigger code change | Open an issue first to align on direction. We'd rather not throw away your PR over a disagreement we could have settled in a comment thread. |

## Development setup

See [docs/10-development.md](docs/10-development.md) for the full walkthrough.
The short version:

```bash
yarn install
cp .env.example .env       # add at minimum ANTHROPIC_API_KEY + FAL_KEY for the AI flow
yarn docker:up             # Postgres + Redis + MinIO
yarn db:migrate
yarn db:seed
yarn start                 # api :4000 + web :3000
```

Demo accounts after seed:

- `admin@cinestudio.dev` / `Test@1234`
- `director@cinestudio.dev` / `Test@1234`

Click **Load Interstellar sample** on the projects page to get a 367-scene
project pre-loaded for testing.

## Pull request checklist

Before opening the PR:

- [ ] Branch is rebased on `main`
- [ ] `yarn lint` passes
- [ ] `yarn test` passes (if you touched code with tests; we don't gate on coverage)
- [ ] You ran the affected pages in the browser and they don't 500
- [ ] If you added a new API endpoint, it's listed in `docs/06-api-reference.md`
- [ ] If you added a new AI provider, it's in the catalog (`cost-catalog.ts`) and the seed
- [ ] Commit message follows [Conventional Commits](https://www.conventionalcommits.org/) — e.g. `feat(api): add comfyui provider`, `fix(web): theme picker hydration mismatch`

## What we ship

We use [Conventional Commits](https://www.conventionalcommits.org/) for commit
messages, which feeds into our changelog. Commits like `wip`, `stuff`,
`fix typo` will be squashed.

Type prefixes we use:

| Prefix     | When                                  |
| ---------- | ------------------------------------- |
| `feat`     | New user-visible capability           |
| `fix`      | Bug fix                               |
| `refactor` | Internal cleanup, no behaviour change |
| `docs`     | Docs only                             |
| `chore`    | Tooling, deps, build config           |
| `perf`     | Performance improvement               |
| `test`     | Test-only change                      |

## What we don't accept

- **Provider adapters for closed-source tools without a public API.** If we can't run it in CI, we can't merge it.
- **Crypto / Web3 integrations.** Not interested.
- **Code that requires a paid SaaS to run.** The platform should run end-to-end on a single machine with open-source tooling. Paid AI providers are _optional_ knobs, not required.
- **Bypassing the AI provider abstraction.** Direct calls to fal.ai / Anthropic / etc. from feature code instead of going through `AIRegistry` will be rejected. The whole point of the registry is provider-swappable code.
- **Massive PRs.** If your change touches 30+ files, talk to us first. We'll help you break it up.

## Adding a new AI provider

The cleanest path:

1. Create `apps/api/src/modules/ai/providers/<name>.provider.ts` extending `BaseProvider`. Look at [`fal.provider.ts`](./apps/api/src/modules/ai/providers/fal.provider.ts) for an async-poll pattern, [`openai.provider.ts`](./apps/api/src/modules/ai/providers/openai.provider.ts) for a sync-result pattern, or [`comfyui.provider.ts`](./apps/api/src/modules/ai/providers/comfyui.provider.ts) for a self-hosted pattern.
2. Add it to `apps/api/src/modules/ai/ai.module.ts` providers list.
3. Inject it into `AIRegistry`'s constructor and add to the registration array.
4. Add pricing to `apps/api/src/modules/ai/cost-catalog.ts`.
5. Add a row to `apps/api/src/prisma/seed.ts`.
6. Add an `.env.example` entry for the API key.

That's it. The UI provider/model dropdowns auto-populate from `AIRegistry.catalog()`.

See [docs/03-ai-providers.md](docs/03-ai-providers.md) for the full walkthrough.

## Repo layout

```
apps/
  api/           NestJS backend
  web/           Next.js PWA
  desktop/       Electron wrapper (optional)
  mcp/           MCP server (for Claude Code / Cursor)
libs/shared/     Cross-app TypeScript libs
docs/            Long-form documentation (read these before opening big PRs)
samples/         Sample data (the Interstellar PDF lives here)
devops/docker/   Postgres + Redis + MinIO compose
```

## Style

- TypeScript strict mode
- Functional React components with hooks
- Tailwind v4 for styling
- No CSS-in-JS
- Two-space indent
- Semicolons
- Single quotes
- We don't use Prettier in CI but please don't reformat the whole file just because

## Questions

Open a [discussion](https://github.com/your-org/cine-studio/discussions) (or
just the issue tracker if discussions aren't enabled yet). Don't email
maintainers directly for code questions; we want the answers searchable.

For security issues, see [SECURITY.md](./SECURITY.md).
