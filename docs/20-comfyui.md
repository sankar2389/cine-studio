# 20 — ComfyUI (self-hosted GPU)

The 21st AI provider. Routes Cine Studio storyboard generations to a local or remote [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server you control — meaning **zero per-image cost** if you have a GPU.

## Why

Every other image provider in our catalog is billed-per-call. ComfyUI is free if you already pay for the hardware (or rent one short-term on RunPod / Vast.ai). For a feature-length project with 200+ shots × 4 variants, that's ~$32 saved per pass on Flux Pro alone.

Bonus: ComfyUI is the de facto playground for custom checkpoints, LoRAs, IPAdapter / ControlNet / PuLID workflows. Things you can't do via fal/Replicate's hosted endpoints.

## Setup

### 1. Run ComfyUI somewhere

Local — clone, install, launch:

```bash
git clone https://github.com/comfyanonymous/ComfyUI
cd ComfyUI && pip install -r requirements.txt
python main.py --listen 0.0.0.0
```

Default URL: `http://127.0.0.1:8188`.

Remote (RunPod, Vast.ai, a friend's GPU box) — same thing, just expose the port. CORS is open by default in ComfyUI dev mode.

### 2. Point Cine Studio at it

In `.env`:

```bash
COMFYUI_API_URL=http://127.0.0.1:8188   # default; change for remote
COMFYUI_API_KEY=                         # only if behind nginx basic auth
```

Restart the API. The provider shows up in the Storyboards picker as **ComfyUI (local / self-hosted)** with 4 built-in models.

### 3. Make sure the required model files exist on the ComfyUI side

The built-in workflows expect these files in `ComfyUI/models/`:

| Workflow         | Files                                                                                                                     | Where to get                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| **SDXL 1.0**     | `checkpoints/sd_xl_base_1.0.safetensors`                                                                                  | https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0 |
| **Flux Schnell** | `unet/flux1-schnell.safetensors` + `clip/t5xxl_fp8_e4m3fn.safetensors` + `clip/clip_l.safetensors` + `vae/ae.safetensors` | https://huggingface.co/black-forest-labs/FLUX.1-schnell         |
| **Flux Dev**     | Same as Schnell but `unet/flux1-dev.safetensors`                                                                          | https://huggingface.co/black-forest-labs/FLUX.1-dev             |
| **Flux PuLID**   | Above + PuLID-Flux custom nodes pack + `pulid/pulid_flux_v0.9.1.safetensors`                                              | https://github.com/balazik/ComfyUI-PuLID-Flux-Enhanced          |

If a workflow's files are missing, ComfyUI returns an error and the storyboard row gets marked FAILED with the message — you'll see it in the Storyboards page.

## How it works

```
Cine Studio                  ComfyUI server
  Storyboard ───▶ submit ─────▶ POST /prompt
       │                            │
       │           prompt_id ◀──────┘
       │
  AIJob row(PENDING)
       │
  BullMQ poll job ─▶ GET /history/{id} ──▶ entry.status.completed?
       │                                          ▼
       │                                       extract SaveImage outputs
       │                                          ▼
       │           ◀── { filename, type, subfolder }
       ▼
  Storyboard.imageUrl = {baseUrl}/view?filename=...&type=output
```

The image URL points at the ComfyUI server, not MinIO. If your ComfyUI is on localhost, the browser loads it directly. If remote, make sure the URL is reachable from the browser (CORS-OK in ComfyUI by default).

Future: an option to download + re-upload to MinIO so storyboard URLs work even after ComfyUI restarts. Punted for V1.

## Built-in workflows

[`apps/api/src/modules/ai/providers/comfyui-workflows.ts`](../apps/api/src/modules/ai/providers/comfyui-workflows.ts) defines the API-format graphs we ship with:

| modelKey        | Steps | Use case                                              |
| --------------- | ----- | ----------------------------------------------------- |
| `sdxl-base-1.0` | 25    | Tested everywhere, reliable, slowest of the four      |
| `flux-schnell`  | 4     | Speed-optimized; 5-second renders                     |
| `flux-dev`      | 20    | Highest quality; ~30 sec/image                        |
| `flux-pulid`    | 20    | Flux Dev + character face lock from a reference image |

Placeholder tokens substituted at submit time:

| Token                      | Source                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `{{PROMPT}}`               | `req.prompt`                                                                                        |
| `{{NEGATIVE}}`             | `req.negativePrompt`                                                                                |
| `{{SEED}}`                 | `req.seed` or a deterministic timestamp-based int                                                   |
| `{{WIDTH}}` / `{{HEIGHT}}` | `req.width` / `req.height` or derived from `req.aspectRatio`                                        |
| `{{REF_IMAGE}}`            | filename returned from `POST /upload/image` (we upload the user's reference image to ComfyUI first) |

## Adding your own workflow

1. Build the workflow in ComfyUI's visual editor
2. Settings → **Dev Mode Options** → **Enable**
3. Click **Save (API Format)** — gives you a JSON file
4. Edit the JSON: replace literal text/seed/dimensions with `{{PROMPT}}` / `{{NEGATIVE}}` / `{{SEED}}` / `{{WIDTH}}` / `{{HEIGHT}}` / `{{REF_IMAGE}}` as needed
5. Add it to `COMFYUI_WORKFLOWS` in [`comfyui-workflows.ts`](../apps/api/src/modules/ai/providers/comfyui-workflows.ts):

```ts
const MY_WORKFLOW: ComfyWorkflow = {
  modelKey: "my-anime-flux",
  displayName: "Anime Flux (LoRA)",
  requiresRefImage: false,
  graph: {
    /* paste your JSON here */
  },
};

export const COMFYUI_WORKFLOWS: ComfyWorkflow[] = [
  SDXL_BASE,
  FLUX_SCHNELL,
  FLUX_DEV,
  FLUX_PULID,
  MY_WORKFLOW,
];
```

Restart the API — it shows up in the model dropdown next time the Storyboards page loads.

## Limitations / V2

- **Single ComfyUI server per Cine Studio instance.** Multi-server load balancing would need a `ComfyUIPool` that round-robins.
- **No streaming progress** — the BullMQ poll loop hits `/history` every 3–5 seconds. ComfyUI has a WebSocket endpoint (`/ws?clientId=…`) that streams per-node progress; could be wired into the SSE job status endpoint.
- **Image URLs point at ComfyUI**, not our MinIO. If ComfyUI restarts and clears its output dir, those URLs 404. Mitigation: add a worker step that downloads + uploads to MinIO, then rewrites `Storyboard.imageUrl`.
- **No video models yet.** ComfyUI has WAN / AnimateDiff / SVD nodes — could add those as `IMAGE_TO_VIDEO` workflows, parallel to fal's video models.
- **Custom-node failure surface is huge.** If a workflow's required custom nodes aren't installed in ComfyUI, the error message is a stack trace from inside the workflow runner. We surface it verbatim — that's the best we can do without parsing ComfyUI internals.

## Cost reporting

Cost catalog entries are `perImageUsd: 0` for all ComfyUI models. The "Usage by project" widget on Settings won't add to the running total for ComfyUI generations — which is technically wrong (electricity costs something) but accurate for the actual cash spend.
