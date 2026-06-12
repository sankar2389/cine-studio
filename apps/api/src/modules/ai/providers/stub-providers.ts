import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import { ProviderModel } from "../types";

/**
 * Stub providers — listed so they appear in the UI catalog and can be enabled
 * by filling in submit/poll once API keys/docs are available.
 * Each exposes its known model catalog so users can pre-plan with them.
 */

@Injectable()
export class StabilityProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE];
  constructor(private readonly config: ConfigService) {
    super("stability", "Stability AI");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.stability.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "sd3.5-large",
        displayName: "Stable Diffusion 3.5 Large",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "sd3.5-medium",
        displayName: "Stable Diffusion 3.5 Medium",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "sd3-large",
        displayName: "Stable Diffusion 3 Large",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "stable-image-ultra",
        displayName: "Stable Image Ultra",
        capability: AICapability.IMAGE,
      },
    ];
  }
}

@Injectable()
export class IdeogramProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE];
  constructor(private readonly config: ConfigService) {
    super("ideogram", "Ideogram");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.ideogram.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "V_3",
        displayName: "Ideogram v3",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "V_2",
        displayName: "Ideogram v2",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "V_2_TURBO",
        displayName: "Ideogram v2 Turbo",
        capability: AICapability.IMAGE,
      },
    ];
  }
}

@Injectable()
export class BflProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE];
  constructor(private readonly config: ConfigService) {
    super("bfl", "Black Forest Labs");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.bfl.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "flux-pro-1.1",
        displayName: "FLUX 1.1 [pro]",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "flux-pro-1.1-ultra",
        displayName: "FLUX 1.1 [pro] Ultra",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "flux-dev",
        displayName: "FLUX [dev]",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "flux-kontext-pro",
        displayName: "FLUX Kontext Pro (edit)",
        capability: AICapability.IMAGE_EDIT,
        supportsRefImage: true,
      },
      {
        modelKey: "flux-kontext-max",
        displayName: "FLUX Kontext Max (edit)",
        capability: AICapability.IMAGE_EDIT,
        supportsRefImage: true,
      },
    ];
  }
}

@Injectable()
export class LeonardoProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE];
  constructor(private readonly config: ConfigService) {
    super("leonardo", "Leonardo.Ai");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.leonardo.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "phoenix-1.0",
        displayName: "Phoenix 1.0",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "lucid-realism",
        displayName: "Lucid Realism",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "flux-precision",
        displayName: "Leonardo Flux Precision",
        capability: AICapability.IMAGE,
      },
    ];
  }
}

@Injectable()
export class MinimaxProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];
  constructor(private readonly config: ConfigService) {
    super("minimax", "MiniMax (Hailuo)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.minimax.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "hailuo-02",
        displayName: "Hailuo 02",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "video-01-live",
        displayName: "Video-01 Live",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 6,
      },
    ];
  }
}

@Injectable()
export class HeygenProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE_TO_VIDEO];
  constructor(private readonly config: ConfigService) {
    super("heygen", "HeyGen (avatars)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.heygen.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "avatar-v3",
        displayName: "HeyGen Avatar v3",
        capability: AICapability.IMAGE_TO_VIDEO,
      },
    ];
  }
}

@Injectable()
export class SynthesiaProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE_TO_VIDEO];
  constructor(private readonly config: ConfigService) {
    super("synthesia", "Synthesia (avatars)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.synthesia.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "synthesia-2024",
        displayName: "Synthesia Avatar 2024",
        capability: AICapability.IMAGE_TO_VIDEO,
      },
    ];
  }
}

@Injectable()
export class SunoProvider extends BaseProvider {
  readonly capabilities = [AICapability.MUSIC, AICapability.AUDIO];
  constructor(private readonly config: ConfigService) {
    super("suno", "Suno (music)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.suno.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "chirp-v4",
        displayName: "Chirp v4 (music)",
        capability: AICapability.MUSIC,
        maxDurationSec: 240,
      },
      {
        modelKey: "chirp-v3-5",
        displayName: "Chirp v3.5",
        capability: AICapability.MUSIC,
        maxDurationSec: 240,
      },
    ];
  }
}

@Injectable()
export class MubertProvider extends BaseProvider {
  readonly capabilities = [AICapability.MUSIC, AICapability.AUDIO];
  constructor(private readonly config: ConfigService) {
    super("mubert", "Mubert (music/loops)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.mubert.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "mubert-text-to-music",
        displayName: "Mubert text-to-music",
        capability: AICapability.MUSIC,
        maxDurationSec: 600,
      },
      {
        modelKey: "mubert-loops",
        displayName: "Mubert loops",
        capability: AICapability.MUSIC,
        maxDurationSec: 60,
      },
    ];
  }
}

@Injectable()
export class GoogleProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.TEXT,
    AICapability.IMAGE,
    AICapability.TEXT_TO_VIDEO,
  ];
  constructor(private readonly config: ConfigService) {
    super("google", "Google (Gemini / Veo / Imagen)");
  }
  isConfigured() {
    return !!this.config.get<string>("ai.google.apiKey");
  }
  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "gemini-2.5-pro",
        displayName: "Gemini 2.5 Pro",
        capability: AICapability.TEXT,
      },
      {
        modelKey: "imagen-4",
        displayName: "Imagen 4",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "veo-3",
        displayName: "Veo 3",
        capability: AICapability.TEXT_TO_VIDEO,
        maxDurationSec: 8,
      },
    ];
  }
}
