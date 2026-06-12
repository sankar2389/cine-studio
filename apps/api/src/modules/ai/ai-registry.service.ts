import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { AICapability } from "@prisma/client";
import { IAIProvider } from "./types";
import { AnthropicProvider } from "./providers/anthropic.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { FalProvider } from "./providers/fal.provider";
import { ReplicateProvider } from "./providers/replicate.provider";
import { RunwayProvider } from "./providers/runway.provider";
import { LumaProvider } from "./providers/luma.provider";
import { HiggsfieldProvider } from "./providers/higgsfield.provider";
import { KlingProvider } from "./providers/kling.provider";
import { PikaProvider } from "./providers/pika.provider";
import { ElevenLabsProvider } from "./providers/elevenlabs.provider";
import { ComfyUIProvider } from "./providers/comfyui.provider";
import {
  StabilityProvider,
  IdeogramProvider,
  BflProvider,
  LeonardoProvider,
  MinimaxProvider,
  HeygenProvider,
  SynthesiaProvider,
  GoogleProvider,
  SunoProvider,
  MubertProvider,
} from "./providers/stub-providers";

@Injectable()
export class AIRegistry {
  private readonly logger = new Logger(AIRegistry.name);
  private readonly providers = new Map<string, IAIProvider>();

  constructor(
    anthropic: AnthropicProvider,
    openai: OpenAIProvider,
    google: GoogleProvider,
    fal: FalProvider,
    replicate: ReplicateProvider,
    runway: RunwayProvider,
    luma: LumaProvider,
    higgsfield: HiggsfieldProvider,
    kling: KlingProvider,
    pika: PikaProvider,
    stability: StabilityProvider,
    ideogram: IdeogramProvider,
    bfl: BflProvider,
    leonardo: LeonardoProvider,
    minimax: MinimaxProvider,
    heygen: HeygenProvider,
    synthesia: SynthesiaProvider,
    elevenlabs: ElevenLabsProvider,
    suno: SunoProvider,
    mubert: MubertProvider,
    comfyui: ComfyUIProvider,
  ) {
    [
      anthropic,
      openai,
      google,
      fal,
      replicate,
      runway,
      luma,
      higgsfield,
      kling,
      pika,
      stability,
      ideogram,
      bfl,
      leonardo,
      minimax,
      heygen,
      synthesia,
      elevenlabs,
      suno,
      mubert,
      comfyui,
    ].forEach((p) => this.register(p));
  }

  register(p: IAIProvider) {
    this.providers.set(p.key, p);
    this.logger.log(
      `Registered ${p.key} (${p.displayName}) — configured: ${p.isConfigured()}`,
    );
  }

  get(key: string): IAIProvider {
    const p = this.providers.get(key);
    if (!p) throw new NotFoundException(`Unknown AI provider: ${key}`);
    return p;
  }

  all(): IAIProvider[] {
    return Array.from(this.providers.values());
  }

  byCapability(cap: AICapability): IAIProvider[] {
    return this.all().filter((p) => p.capabilities.includes(cap));
  }

  catalog() {
    return this.all().map((p) => ({
      key: p.key,
      displayName: p.displayName,
      capabilities: p.capabilities,
      isConfigured: p.isConfigured(),
      models: p.listModels(),
    }));
  }
}
