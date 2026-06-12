/**
 * Reference ComfyUI workflows used by the ComfyUIProvider.
 *
 * These are the API-format graphs (NOT the UI-format saved from "Save Workflow").
 * To get the API format, open ComfyUI, enable "Dev Mode Options" in Settings,
 * then click "Save (API Format)" — the JSON it emits is what we embed here.
 *
 * Placeholder tokens substituted at submit time:
 *   {{PROMPT}}       — positive text prompt
 *   {{NEGATIVE}}     — negative text prompt
 *   {{SEED}}         — integer seed (random when -1)
 *   {{WIDTH}}        — output width
 *   {{HEIGHT}}       — output height
 *   {{REF_IMAGE}}    — ComfyUI-side filename of an uploaded reference image
 *
 * Users with their own pipelines: copy one of these, tweak, and register it
 * via the `customWorkflowJson` provider option (TODO — currently the catalog
 * is fixed; see docs/20-comfyui.md).
 */
export interface ComfyWorkflow {
  modelKey: string;
  displayName: string;
  requiresRefImage?: boolean;
  /** ComfyUI API-format workflow with `{{PLACEHOLDER}}` tokens. */
  graph: Record<string, ComfyNode>;
}

interface ComfyNode {
  inputs: Record<string, unknown>;
  class_type: string;
  _meta?: { title?: string };
}

const SDXL_BASE: ComfyWorkflow = {
  modelKey: "sdxl-base-1.0",
  displayName: "SDXL 1.0 (text-to-image)",
  graph: {
    "3": {
      inputs: {
        seed: "{{SEED}}" as any,
        steps: 25,
        cfg: 7,
        sampler_name: "euler",
        scheduler: "normal",
        denoise: 1,
        model: ["4", 0],
        positive: ["6", 0],
        negative: ["7", 0],
        latent_image: ["5", 0],
      },
      class_type: "KSampler",
    },
    "4": {
      inputs: { ckpt_name: "sd_xl_base_1.0.safetensors" },
      class_type: "CheckpointLoaderSimple",
    },
    "5": {
      inputs: {
        width: "{{WIDTH}}" as any,
        height: "{{HEIGHT}}" as any,
        batch_size: 1,
      },
      class_type: "EmptyLatentImage",
    },
    "6": {
      inputs: { text: "{{PROMPT}}", clip: ["4", 1] },
      class_type: "CLIPTextEncode",
      _meta: { title: "Positive" },
    },
    "7": {
      inputs: { text: "{{NEGATIVE}}", clip: ["4", 1] },
      class_type: "CLIPTextEncode",
      _meta: { title: "Negative" },
    },
    "8": {
      inputs: { samples: ["3", 0], vae: ["4", 2] },
      class_type: "VAEDecode",
    },
    "9": {
      inputs: { filename_prefix: "cinestudio_sdxl", images: ["8", 0] },
      class_type: "SaveImage",
    },
  },
};

const FLUX_SCHNELL: ComfyWorkflow = {
  modelKey: "flux-schnell",
  displayName: "Flux Schnell (fast, free)",
  graph: {
    "6": {
      inputs: { text: "{{PROMPT}}", clip: ["11", 0] },
      class_type: "CLIPTextEncode",
    },
    "8": {
      inputs: { samples: ["13", 0], vae: ["10", 0] },
      class_type: "VAEDecode",
    },
    "9": {
      inputs: { filename_prefix: "cinestudio_flux", images: ["8", 0] },
      class_type: "SaveImage",
    },
    "10": { inputs: { vae_name: "ae.safetensors" }, class_type: "VAELoader" },
    "11": {
      inputs: {
        clip_name1: "t5xxl_fp8_e4m3fn.safetensors",
        clip_name2: "clip_l.safetensors",
        type: "flux",
      },
      class_type: "DualCLIPLoader",
    },
    "12": {
      inputs: {
        unet_name: "flux1-schnell.safetensors",
        weight_dtype: "fp8_e4m3fn",
      },
      class_type: "UNETLoader",
    },
    "13": {
      inputs: {
        noise: ["25", 0],
        guider: ["22", 0],
        sampler: ["16", 0],
        sigmas: ["17", 0],
        latent_image: ["5", 0],
      },
      class_type: "SamplerCustomAdvanced",
    },
    "16": { inputs: { sampler_name: "euler" }, class_type: "KSamplerSelect" },
    "17": {
      inputs: { scheduler: "simple", steps: 4, denoise: 1, model: ["12", 0] },
      class_type: "BasicScheduler",
    },
    "22": {
      inputs: { model: ["12", 0], conditioning: ["6", 0] },
      class_type: "BasicGuider",
    },
    "25": {
      inputs: { noise_seed: "{{SEED}}" as any },
      class_type: "RandomNoise",
    },
    "5": {
      inputs: {
        width: "{{WIDTH}}" as any,
        height: "{{HEIGHT}}" as any,
        batch_size: 1,
      },
      class_type: "EmptyLatentImage",
    },
  },
};

const FLUX_DEV: ComfyWorkflow = {
  modelKey: "flux-dev",
  displayName: "Flux Dev (higher quality)",
  graph: {
    ...FLUX_SCHNELL.graph,
    "12": {
      inputs: {
        unet_name: "flux1-dev.safetensors",
        weight_dtype: "fp8_e4m3fn",
      },
      class_type: "UNETLoader",
    },
    "17": {
      inputs: { scheduler: "simple", steps: 20, denoise: 1, model: ["12", 0] },
      class_type: "BasicScheduler",
    },
  },
};

const FLUX_PULID: ComfyWorkflow = {
  modelKey: "flux-pulid",
  displayName: "Flux + PuLID (face lock w/ reference)",
  requiresRefImage: true,
  graph: {
    ...FLUX_DEV.graph,
    // Reference image load + PuLID face apply.
    // Requires the PuLID-Flux custom-nodes pack: https://github.com/balazik/ComfyUI-PuLID-Flux-Enhanced
    "30": {
      inputs: { image: "{{REF_IMAGE}}" as any },
      class_type: "LoadImage",
    },
    "31": {
      inputs: { pulid_file: "pulid_flux_v0.9.1.safetensors" },
      class_type: "PulidFluxModelLoader",
    },
    "32": {
      inputs: { provider: "CPU" },
      class_type: "PulidFluxInsightFaceLoader",
    },
    "33": { inputs: { provider: "CPU" }, class_type: "PulidFluxEvaClipLoader" },
    "34": {
      inputs: {
        model: ["12", 0],
        pulid_flux: ["31", 0],
        eva_clip: ["33", 0],
        face_analysis: ["32", 0],
        image: ["30", 0],
        weight: 0.9,
        start_at: 0,
        end_at: 1,
        fusion: "mean",
      },
      class_type: "ApplyPulidFlux",
    },
    // re-wire guider to use PuLID-applied model
    "22": {
      inputs: { model: ["34", 0], conditioning: ["6", 0] },
      class_type: "BasicGuider",
    },
  },
};

export const COMFYUI_WORKFLOWS: ComfyWorkflow[] = [
  SDXL_BASE,
  FLUX_SCHNELL,
  FLUX_DEV,
  FLUX_PULID,
];

export function findWorkflow(
  modelKey: string | undefined,
): ComfyWorkflow | undefined {
  return COMFYUI_WORKFLOWS.find((w) => w.modelKey === modelKey);
}
