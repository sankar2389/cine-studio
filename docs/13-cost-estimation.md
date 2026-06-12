# 13 — Cost estimation

Preflight cost estimates + post-generation usage telemetry. Borrowed from ArcReel's `cost_estimation.py` + vibeframe's `vibe plan`.

## Why

Cine Studio routes 20+ providers, each with very different prices (Flux Dev at $0.025/image vs Veo 3 at $6/clip). Users were one click away from burning a meaningful budget with no warning. The cost layer adds a preflight estimate and a usage tally.

## Layers

```
┌─────────────────────────────────────────────────────────┐
│  apps/api/src/modules/ai/cost-catalog.ts                │
│  Static `COST_CATALOG[providerKey:modelKey]` map        │
│  Hand-maintained from public list prices                │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│  cost-estimate.service.ts                               │
│  • estimate(req) — multiplies catalog entries           │
│  • usageForProject(projectId) — sums AIJob.costUsd      │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│  cost.controller.ts                                     │
│  POST /ai/cost/estimate                                 │
│  GET  /ai/cost/catalog                                  │
│  GET  /projects/:pid/cost/usage                         │
└─────────────────────────────────────────────────────────┘
```

Plus a `<CostPreflight>` React component that lives on the Storyboards page, Videos page, Audio page — anywhere a Generate button can spend money.

## Catalog

[`COST_CATALOG`](../apps/api/src/modules/ai/cost-catalog.ts) is a hand-maintained map of `${providerKey}:${modelKey}` → `ModelCost`:

```ts
{
  perCallUsd?: number       // e.g. video clip $1.4 per 5s call
  perSecUsd?: number        // alternative: pure per-second pricing
  perImageUsd?: number      // image gen
  per1kInputUsd?: number    // LLM tokens / TTS chars
  per1kOutputUsd?: number   // LLM tokens
  notes?: string
}
```

When both `perCallUsd` and `perSecUsd` are set, they're added (some providers charge a base + per-second).

**Maintaining the catalog**: prices move. If a provider drops Flux Pro by 30%, edit the catalog file — no migration needed. The web UI shows "no catalog price" if we don't have an entry, falling back to post-generation usage as the source of truth.

## Estimate API

```http
POST /api/ai/cost/estimate
{
  "providerKey": "fal",
  "modelKey": "fal-ai/flux-pro/v1.1",
  "numImages": 1,
  "numVariants": 4
}
```

Response:

```json
{
  "providerKey": "fal",
  "modelKey": "fal-ai/flux-pro/v1.1",
  "isConfigured": true,
  "estUsd": 0.16,
  "estInr": "₹13.44",
  "breakdown": ["4 × $0.0400/image = $0.1600"],
  "cataloged": true
}
```

## Usage API

```http
GET /api/projects/:pid/cost/usage
```

Aggregates `AIJob.costUsd` for the project, with a per-provider breakdown.

## Web component

```tsx
import { CostPreflight } from "@/components/cost-preflight";

<CostPreflight
  providerKey={providerKey}
  modelKey={modelKey}
  numImages={1}
  numVariants={numVariants}
/>;
```

Renders a small pill with the estimate. Goes amber + warning icon when the estimate exceeds $2 USD (a guardrail against accidentally batching 100 Kling 2 Master clips).

The Settings page now also shows per-project totals + per-provider breakdown.

## Limitations

- **Catalog drift** — prices change weekly. We don't auto-poll provider pricing endpoints (most don't expose one). Plan a quarterly refresh, or wire a provider-specific lookup.
- **No budgets/caps** — there's no enforcement. A "Block when project exceeds ₹X" toggle would go in `cost-estimate.service` and check before enqueueing.
- **LLM token counting** — LLM cost is recorded as `0` because we don't pre-count tokens. Add `tiktoken`-style counting for Anthropic/OpenAI and the estimate becomes accurate.
- **Cost recorded post-hoc** — most providers don't return cost in their response; we compute from catalog at generation time and stamp `AIJob.costUsd`. If the catalog is wrong, the recorded cost is wrong too.

## Roadmap

- Per-org budget caps + Slack/email alert at 80%
- Auto-currency: detect locale, surface USD/INR/EUR
- Real-time price scraping via a daily cron from `pricing-watchdog`
- Cost-aware model routing: "give me the cheapest model that scored ≥3.5 in last 7 days"
