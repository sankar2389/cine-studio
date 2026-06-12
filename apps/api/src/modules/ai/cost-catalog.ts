/**
 * Cost catalog — best-effort USD prices per provider+model.
 *
 * These are public list prices as of mid-2026; actual billing may differ based on
 * your plan. Surfaced via the CostEstimateService so users see a preflight estimate
 * before they spend.
 *
 * Lookup key: `${providerKey}:${modelKey}`.
 * Per-call price applies once per generation. Per-second applies to video length.
 * If both are set, both are added (e.g. some providers charge a base + per-second).
 */
export interface ModelCost {
  perCallUsd?: number;
  perSecUsd?: number;
  perImageUsd?: number;
  per1kInputUsd?: number; // for LLMs
  per1kOutputUsd?: number;
  notes?: string;
}

export const COST_CATALOG: Record<string, ModelCost> = {
  // --- LLM ---
  "anthropic:claude-opus-4-7": { per1kInputUsd: 0.015, per1kOutputUsd: 0.075 },
  "anthropic:claude-sonnet-4-6": {
    per1kInputUsd: 0.003,
    per1kOutputUsd: 0.015,
  },
  "anthropic:claude-haiku-4-5": {
    per1kInputUsd: 0.0008,
    per1kOutputUsd: 0.004,
  },
  "openai:gpt-4.1": { per1kInputUsd: 0.0025, per1kOutputUsd: 0.01 },
  "openai:o3": { per1kInputUsd: 0.005, per1kOutputUsd: 0.02 },
  "openai:gpt-image-1": { perImageUsd: 0.04 },
  "openai:dall-e-3": { perImageUsd: 0.04 },

  // --- Image (fal.ai) ---
  "fal:fal-ai/flux-pro/v1.1-ultra": { perImageUsd: 0.06 },
  "fal:fal-ai/flux-pro/v1.1": { perImageUsd: 0.04 },
  "fal:fal-ai/flux/dev": { perImageUsd: 0.025 },
  "fal:fal-ai/flux-lora": { perImageUsd: 0.04 },
  "fal:fal-ai/flux-pulid": { perImageUsd: 0.05 },
  "fal:fal-ai/ideogram/v2": { perImageUsd: 0.05 },
  "fal:fal-ai/recraft-v3": { perImageUsd: 0.04 },
  "fal:fal-ai/stable-diffusion-v35-large": { perImageUsd: 0.03 },
  "fal:fal-ai/flux/dev/image-to-image": { perImageUsd: 0.03 },
  "fal:fal-ai/flux-pro/v1/redux": { perImageUsd: 0.04 },

  // --- Image (Replicate) ---
  "replicate:black-forest-labs/flux-1.1-pro-ultra": { perImageUsd: 0.06 },
  "replicate:black-forest-labs/flux-schnell": { perImageUsd: 0.003 },
  "replicate:stability-ai/stable-diffusion-3.5-large": { perImageUsd: 0.035 },
  "replicate:ideogram-ai/ideogram-v2": { perImageUsd: 0.08 },
  "replicate:recraft-ai/recraft-v3": { perImageUsd: 0.04 },

  // --- Video (fal.ai) ---
  "fal:fal-ai/kling-video/v2/master/image-to-video": {
    perCallUsd: 1.4,
    notes: "5s default; ~$1.4 per 5s",
  },
  "fal:fal-ai/kling-video/v1.6/standard/image-to-video": { perCallUsd: 0.3 },
  "fal:fal-ai/luma-dream-machine": { perCallUsd: 0.5 },
  "fal:fal-ai/luma-dream-machine/ray-2": { perCallUsd: 1.5 },
  "fal:fal-ai/minimax/hailuo-02/standard/image-to-video": { perCallUsd: 0.45 },
  "fal:fal-ai/runway-gen3/turbo/image-to-video": { perCallUsd: 0.5 },
  "fal:fal-ai/pixverse/v4/image-to-video": { perCallUsd: 0.35 },
  "fal:fal-ai/veo3": { perCallUsd: 6.0, notes: "Premium; 8s clip" },
  "fal:fal-ai/wan-pro/image-to-video": { perCallUsd: 0.4 },
  "fal:fal-ai/ltx-video": { perCallUsd: 0.15 },

  // --- Video (other providers) ---
  "runway:gen3a_turbo": { perCallUsd: 0.5 },
  "runway:gen3a": { perCallUsd: 1.0 },
  "runway:gen4_turbo": { perCallUsd: 1.2 },
  "luma:ray-2": { perCallUsd: 1.5 },
  "luma:ray-1-6": { perCallUsd: 0.4 },
  "higgsfield:higgsfield-soul": { perCallUsd: 0.6 },
  "higgsfield:higgsfield-lite": { perCallUsd: 0.3 },
  "higgsfield:higgsfield-mix": { perCallUsd: 0.8 },
  "kling:kling-v2-master": { perCallUsd: 1.4 },
  "kling:kling-v1.6-pro": { perCallUsd: 0.6 },
  "kling:kling-v1.6-std": { perCallUsd: 0.3 },
  "pika:pika-2.2": { perCallUsd: 0.45 },
  "pika:pika-2.1": { perCallUsd: 0.3 },

  // --- ComfyUI (self-hosted GPU — free) ---
  "comfyui:sdxl-base-1.0": {
    perImageUsd: 0,
    notes: "Local GPU — your electricity bill, not our problem",
  },
  "comfyui:flux-schnell": { perImageUsd: 0, notes: "Local GPU" },
  "comfyui:flux-dev": { perImageUsd: 0, notes: "Local GPU" },
  "comfyui:flux-pulid": {
    perImageUsd: 0,
    notes: "Local GPU; requires PuLID-Flux custom nodes",
  },

  // --- Audio (ElevenLabs) — per 1k chars ---
  "elevenlabs:eleven_multilingual_v2": {
    per1kInputUsd: 0.3,
    notes: "per 1k chars output (~$0.30 per ~150 words)",
  },
  "elevenlabs:eleven_turbo_v2_5": { per1kInputUsd: 0.15 },
  "elevenlabs:eleven_flash_v2_5": { per1kInputUsd: 0.075 },
  "elevenlabs:eleven_v3": { per1kInputUsd: 0.36 },

  // --- Audio (music) ---
  "suno:chirp-v4": { perCallUsd: 0.05, notes: "placeholder until public API" },
  "mubert:mubert-text-to-music": { perCallUsd: 0.04 },
};

export function lookupCost(
  providerKey: string,
  modelKey: string | null | undefined,
): ModelCost | undefined {
  if (!modelKey) return undefined;
  return COST_CATALOG[`${providerKey}:${modelKey}`];
}

/** Pretty INR string for the UI. Uses a rough USD→INR conversion. */
export function usdToInr(usd: number, rate = 84): string {
  if (usd === 0) return "₹0";
  if (usd < 0.01) return `₹${(usd * rate).toFixed(2)}`;
  return `₹${(usd * rate).toFixed(2)}`;
}
