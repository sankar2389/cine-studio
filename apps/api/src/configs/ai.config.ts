import { registerAs } from "@nestjs/config";

export default registerAs("ai", () => ({
  // LLM
  anthropic: { apiKey: process.env.ANTHROPIC_API_KEY || "" },
  openai: { apiKey: process.env.OPENAI_API_KEY || "" },
  google: { apiKey: process.env.GOOGLE_API_KEY || "" },

  // Image gen
  fal: { apiKey: process.env.FAL_KEY || "" },
  replicate: { apiToken: process.env.REPLICATE_API_TOKEN || "" },
  stability: { apiKey: process.env.STABILITY_API_KEY || "" },
  ideogram: { apiKey: process.env.IDEOGRAM_API_KEY || "" },
  bfl: { apiKey: process.env.BFL_API_KEY || "" },
  leonardo: { apiKey: process.env.LEONARDO_API_KEY || "" },

  // Audio
  elevenlabs: { apiKey: process.env.ELEVENLABS_API_KEY || "" },
  suno: { apiKey: process.env.SUNO_API_KEY || "" },
  mubert: { apiKey: process.env.MUBERT_API_KEY || "" },

  // ComfyUI (local/self-hosted GPU)
  comfyui: {
    apiUrl: process.env.COMFYUI_API_URL || "http://127.0.0.1:8188",
    apiKey: process.env.COMFYUI_API_KEY || "",
  },

  // Video gen
  runway: { apiKey: process.env.RUNWAY_API_KEY || "" },
  luma: { apiKey: process.env.LUMA_API_KEY || "" },
  pika: { apiKey: process.env.PIKA_API_KEY || "" },
  higgsfield: { apiKey: process.env.HIGGSFIELD_API_KEY || "" },
  kling: { apiKey: process.env.KLING_API_KEY || "" },
  minimax: { apiKey: process.env.MINIMAX_API_KEY || "" },
  heygen: { apiKey: process.env.HEYGEN_API_KEY || "" },
  synthesia: { apiKey: process.env.SYNTHESIA_API_KEY || "" },

  // Defaults
  defaultLlmProvider: process.env.DEFAULT_LLM_PROVIDER || "anthropic",
  defaultImageProvider: process.env.DEFAULT_IMAGE_PROVIDER || "fal",
  defaultVideoProvider: process.env.DEFAULT_VIDEO_PROVIDER || "fal",
}));
