# 03 — AI providers

This is the **unique architectural piece** of Cine Studio. 17 providers behind one interface, picked at generation time by the user.

## The interface

Every provider implements [`IAIProvider`](../apps/api/src/modules/ai/types.ts):

```ts
interface IAIProvider {
  readonly key: string; // "fal", "runway", "higgsfield", …
  readonly displayName: string;
  readonly capabilities: AICapability[]; // [IMAGE, IMAGE_TO_VIDEO, …]

  isConfigured(): boolean; // does the API key exist in env?
  listModels(): ProviderModel[]; // catalog (used to populate UI dropdowns)

  generateText?(req: TextGenRequest): Promise<TextGenResult>;
  generateImage?(req: ImageGenRequest): Promise<JobSubmitResult>;
  generateVideo?(req: VideoGenRequest): Promise<JobSubmitResult>;
  pollJob?(externalJobId: string): Promise<JobPollResult>;
}
```

The methods are optional — a provider declares its `capabilities` and only implements the relevant methods. The registry routes calls by capability so a missing method is a programmer error, not a runtime surprise.

## Submit / poll pattern

Both `generateImage` and `generateVideo` return a `JobSubmitResult`:

```ts
interface JobSubmitResult {
  externalJobId: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  outputUrls?: string[]; // sync providers (OpenAI image) populate this immediately
  raw?: unknown;
}
```

If `status === 'SUCCEEDED'` and `outputUrls[0]` is set, the BullMQ worker writes the URL to the row and stops. Otherwise it enqueues a `poll-storyboard` / `poll-video` job that calls `provider.pollJob(externalJobId)` with exponential-ish backoff (see [05-bullmq-pipeline.md](./05-bullmq-pipeline.md)).

## Reference-image plumbing

Three "slots" on `ImageGenRequest` for reference images, all just URLs:

| Field                  | Use case                                                                 |
| ---------------------- | ------------------------------------------------------------------------ |
| `characterRefUrl`      | Lock a character's face/look across many boards (PuLID, IP-Adapter Face) |
| `styleRefUrl`          | Lock the global visual style (Flux Redux, IP-Adapter Style)              |
| `referenceImageUrls[]` | General-purpose reference list — pose refs, composition refs, etc.       |
| `refStrength`          | 0..1 strength of the reference influence                                 |

Each provider's adapter maps these to whatever its model API actually expects. Example from `fal.provider.ts`:

```ts
const refs = [
  req.characterRefUrl,
  req.styleRefUrl,
  ...(req.referenceImageUrls || []),
].filter(Boolean);
if (refs.length) body.image_url = refs[0];
if (req.refStrength !== undefined) body.strength = req.refStrength;
```

For models with separate inputs (e.g. Flux PuLID has `face_image`, Flux Redux has `image`), branch on the model key:

```ts
if (model.includes("pulid")) body.face_image = req.characterRefUrl;
else if (model.includes("redux")) body.image = req.styleRefUrl;
else body.image_url = refs[0];
```

## The registry

[`AIRegistry`](../apps/api/src/modules/ai/ai-registry.service.ts) is a NestJS singleton that holds every provider in a `Map<string, IAIProvider>`. It's constructed by injecting **every** provider class — adding a new one is a 3-step change:

1. Create `apps/api/src/modules/ai/providers/<name>.provider.ts` extending `BaseProvider`
2. Add it to the `providers:` array in `ai.module.ts`
3. Add it to the `AIRegistry` constructor and to its registration list

The registry exposes three lookups:

```ts
registry.get("fal"); // IAIProvider — throws NotFoundException if unknown
registry.all(); // IAIProvider[]
registry.byCapability(AICapability.IMAGE); // IAIProvider[] filtered
registry.catalog(); // serializable shape for the UI
```

`registry.catalog()` is what `GET /api/ai/providers` returns — the web app uses this to populate both the provider dropdown AND the model dropdown for the selected provider:

```json
[
  {
    "key": "fal",
    "displayName": "fal.ai",
    "capabilities": ["IMAGE", "IMAGE_TO_IMAGE", "IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"],
    "isConfigured": true,
    "models": [
      { "modelKey": "fal-ai/flux-pro/v1.1-ultra", "displayName": "Flux 1.1 Pro Ultra", "capability": "IMAGE", "maxWidth": 2048 },
      { "modelKey": "fal-ai/kling-video/v2/master/image-to-video", "displayName": "Kling 2 Master (i2v)", "capability": "IMAGE_TO_VIDEO", "supportsRefImage": true, "maxDurationSec": 10 },
      ...
    ]
  },
  ...
]
```

The frontend uses `?capability=IMAGE` to filter both the providers AND the models within each provider.

## The 17 registered providers

### LLM / Text (3)

| Key         | Provider         | Status       | Models                                               |
| ----------- | ---------------- | ------------ | ---------------------------------------------------- |
| `anthropic` | Anthropic Claude | **wired**    | claude-opus-4-7, claude-sonnet-4-6, claude-haiku-4-5 |
| `openai`    | OpenAI           | **wired**    | gpt-4.1, o3                                          |
| `google`    | Google (Gemini)  | stub catalog | gemini-2.5-pro                                       |

### Image (8)

| Key         | Provider          | Status       | Notable models                                                                                                     |
| ----------- | ----------------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `fal`       | fal.ai            | **wired**    | Flux 1.1 Pro Ultra, Flux LoRA, Flux PuLID (face lock), Ideogram v2, Recraft v3, SD 3.5 Large, Flux i2i, Flux Redux |
| `replicate` | Replicate         | **wired**    | Flux 1.1 Pro Ultra, Flux Schnell, SD 3.5 Large, Ideogram v2, Recraft v3                                            |
| `openai`    | OpenAI            | **wired**    | gpt-image-1, dall-e-3                                                                                              |
| `stability` | Stability AI      | stub catalog | sd3.5-large, sd3.5-medium, stable-image-ultra                                                                      |
| `ideogram`  | Ideogram          | stub catalog | V_3, V_2, V_2_TURBO                                                                                                |
| `bfl`       | Black Forest Labs | stub catalog | FLUX 1.1 [pro] Ultra, FLUX Kontext Pro (edit), FLUX Kontext Max                                                    |
| `leonardo`  | Leonardo.Ai       | stub catalog | Phoenix 1.0, Lucid Realism                                                                                         |
| `google`    | Google Imagen     | stub catalog | imagen-4                                                                                                           |

### Image-to-video (11)

| Key          | Provider            | Status                      | Notable models                                                                                            |
| ------------ | ------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `fal`        | fal.ai              | **wired**                   | Kling 2 Master, Kling 1.6 Std, Luma Ray 2, Hailuo 02, Runway Gen-3 Turbo, PixVerse v4, Wan Pro, LTX Video |
| `replicate`  | Replicate           | **wired**                   | MiniMax Video 01, Kling 1.6 Std, Luma Ray, Hunyuan Video, LTX Video                                       |
| `runway`     | Runway              | **wired**                   | gen3a_turbo, gen3a, gen4_turbo                                                                            |
| `luma`       | Luma AI             | **wired**                   | ray-2, ray-1-6                                                                                            |
| `higgsfield` | Higgsfield          | **wired (motion presets!)** | soul, lite, mix                                                                                           |
| `kling`      | Kling AI direct     | **wired**                   | kling-v2-master, kling-v1.6-pro, kling-v1.6-std                                                           |
| `pika`       | Pika                | **wired**                   | pika-2.2, pika-2.1, pika-1.5                                                                              |
| `minimax`    | MiniMax (Hailuo)    | stub catalog                | hailuo-02, video-01-live                                                                                  |
| `heygen`     | HeyGen (avatars)    | stub catalog                | avatar-v3                                                                                                 |
| `synthesia`  | Synthesia (avatars) | stub catalog                | synthesia-2024                                                                                            |
| `google`     | Google Veo          | stub catalog                | veo-3                                                                                                     |

**Wired** means the adapter's `generateImage` / `generateVideo` / `pollJob` are implemented and just need an API key in `.env`.
**Stub catalog** means the adapter knows its model list (so it shows up in the picker) but submit/poll throw — open the file and fill them in.

## Higgsfield camera presets

Higgsfield is the most cinematic of the i2v providers because it ships **named camera moves** as a first-class input. The 17 presets are exposed as a string in `VideoGenRequest.cameraMovement`:

```
bullet_time · crash_zoom_in · crash_zoom_out · vertigo
arc_left · arc_right · dolly_in · dolly_out
crane_up · crane_down · whip_pan · fpv_drone
orbit · parallax · snorricam · dutch_in · static
```

The full list lives in two places:

- `HiggsfieldProvider.cameraPresets` (server, source of truth)
- `HIGGSFIELD_CAMERA_PRESETS` in `libs/shared/ai/src/index.ts` (web UI, with labels)

The UI shows the preset dropdown **only when the user picks Higgsfield** — see `apps/web/app/(app)/projects/[slug]/visualize/videos/page.tsx`.

## Configuration

### Env variables

Every provider gets exactly one env var (see [`.env.example`](../.env.example)):

```
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
GOOGLE_API_KEY=
FAL_KEY=
REPLICATE_API_TOKEN=
STABILITY_API_KEY=
IDEOGRAM_API_KEY=
BFL_API_KEY=
LEONARDO_API_KEY=
RUNWAY_API_KEY=
LUMA_API_KEY=
PIKA_API_KEY=
HIGGSFIELD_API_KEY=
KLING_API_KEY=
MINIMAX_API_KEY=
HEYGEN_API_KEY=
SYNTHESIA_API_KEY=

DEFAULT_LLM_PROVIDER=anthropic
DEFAULT_IMAGE_PROVIDER=fal
DEFAULT_VIDEO_PROVIDER=fal
```

A provider with no key still appears in the UI dropdown but is **disabled** (greyed out with "(no key)" suffix). Users see what's possible without us forcing them to read the README.

### Defaults for the MVP flow

For the happy-path vertical, you only need two keys:

```
ANTHROPIC_API_KEY=...   # breakdown, shot list, prompt building
FAL_KEY=...             # storyboard images + image-to-video clips
```

fal.ai is the broadest single-API surface — Flux for images, Kling/Hailuo/Luma/Runway/Wan for video, all behind one key.

## Adding a new provider — full walkthrough

Let's say a new image model lands at `super-imagen.ai`.

### 1. Add the env var

```diff
# .env.example
+ SUPERIMAGEN_API_KEY=
```

```diff
# apps/api/src/configs/ai.config.ts
- ai: { ... }
+ superimagen: { apiKey: process.env.SUPERIMAGEN_API_KEY || '' },
```

### 2. Create the adapter

```ts
// apps/api/src/modules/ai/providers/superimagen.provider.ts
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  ImageGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
} from "../types";

@Injectable()
export class SuperImagenProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE];
  private apiKey?: string;

  constructor(private readonly config: ConfigService) {
    super("superimagen", "SuperImagen");
    this.apiKey = this.config.get<string>("ai.superimagen.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "super-v2",
        displayName: "Super v2",
        capability: AICapability.IMAGE,
        supportsRefImage: true,
      },
    ];
  }

  async generateImage(req: ImageGenRequest): Promise<JobSubmitResult> {
    const res = await fetch("https://api.superimagen.ai/v1/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        prompt: req.prompt,
        model: req.modelKey ?? "super-v2",
        reference_image: req.characterRefUrl ?? req.referenceImageUrls?.[0],
      }),
    });
    if (!res.ok)
      throw new Error(`superimagen ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return { externalJobId: data.id, status: "PENDING", raw: data };
  }

  async pollJob(id: string): Promise<JobPollResult> {
    const res = await fetch(`https://api.superimagen.ai/v1/jobs/${id}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    const data: any = await res.json();
    return {
      status: data.status.toUpperCase(),
      outputUrls: data.image_url ? [data.image_url] : [],
      raw: data,
    };
  }
}
```

### 3. Register in `ai.module.ts` and `ai-registry.service.ts`

```diff
// apps/api/src/modules/ai/ai.module.ts
+ import { SuperImagenProvider } from './providers/superimagen.provider';

  providers: [
    ...,
+   SuperImagenProvider,
    AIRegistry,
  ],
```

```diff
// apps/api/src/modules/ai/ai-registry.service.ts
+ import { SuperImagenProvider } from './providers/superimagen.provider';

  constructor(
    ...,
+   superimagen: SuperImagenProvider,
  ) {
    [
      ...,
+     superimagen,
    ].forEach((p) => this.register(p));
  }
```

### 4. (Optional) Add it to seed

```diff
// apps/api/src/prisma/seed.ts
  const providers = [
    ...,
+   { key: 'superimagen', displayName: 'SuperImagen', capabilities: ['IMAGE'] as any },
  ];
```

Restart the API and the provider shows up in the Storyboards page picker. No frontend changes needed — the UI is driven by `/api/ai/providers`.

## Filling in a stub provider

The 8 stub providers have working `listModels()` but throw on `generateImage` / `generateVideo`. To fill one in:

1. Open the file (e.g. `apps/api/src/modules/ai/providers/stub-providers.ts` for the smaller ones, or split into its own file)
2. Implement `generateImage(req)` (and `generateVideo(req)` if applicable) following the **submit / poll pattern**
3. Implement `pollJob(externalJobId)` if the API is async
4. Test with a real key

Reference implementations: `runway.provider.ts` (async with `X-Runway-Version` header), `luma.provider.ts` (async with `state` enum), `fal.provider.ts` (`request_id` in `externalJobId`).

## Cost & rate limiting

Currently **not enforced server-side**. The `AIJob.costUsd` field is populated from provider responses when available but no per-user/per-org budget exists.

For a production deployment add a `BudgetGuard` that checks an `OrgBudget` row before enqueueing — see [09-deployment.md](./09-deployment.md).
