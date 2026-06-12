import { Global, Module } from "@nestjs/common";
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
import { AIRegistry } from "./ai-registry.service";
import { AIProviderController } from "./ai-provider.controller";
import { CostEstimateService } from "./cost-estimate.service";
import { CostController } from "./cost.controller";

@Global()
@Module({
  controllers: [AIProviderController, CostController],
  providers: [
    AnthropicProvider,
    OpenAIProvider,
    GoogleProvider,
    FalProvider,
    ReplicateProvider,
    RunwayProvider,
    LumaProvider,
    HiggsfieldProvider,
    KlingProvider,
    PikaProvider,
    StabilityProvider,
    IdeogramProvider,
    BflProvider,
    LeonardoProvider,
    MinimaxProvider,
    HeygenProvider,
    SynthesiaProvider,
    ElevenLabsProvider,
    SunoProvider,
    MubertProvider,
    ComfyUIProvider,
    AIRegistry,
    CostEstimateService,
  ],
  exports: [AIRegistry, CostEstimateService, ElevenLabsProvider],
})
export class AIModule {}
