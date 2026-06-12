import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  ImageGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
  VideoGenRequest,
} from "../types";

/**
 * Replicate — POST predictions, poll until done.
 * Models are addressed as "owner/name:version".
 */
@Injectable()
export class ReplicateProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE,
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];
  private token?: string;
  private baseUrl = "https://api.replicate.com/v1";

  constructor(private readonly config: ConfigService) {
    super("replicate", "Replicate");
    this.token = this.config.get<string>("ai.replicate.apiToken");
  }

  isConfigured() {
    return !!this.token;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "black-forest-labs/flux-1.1-pro-ultra",
        displayName: "Flux 1.1 Pro Ultra",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "black-forest-labs/flux-schnell",
        displayName: "Flux Schnell",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "stability-ai/stable-diffusion-3.5-large",
        displayName: "SD 3.5 Large",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "ideogram-ai/ideogram-v2",
        displayName: "Ideogram v2",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "recraft-ai/recraft-v3",
        displayName: "Recraft v3",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "minimax/video-01",
        displayName: "MiniMax Video 01",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 6,
      },
      {
        modelKey: "kwaivgi/kling-v1.6-standard",
        displayName: "Kling 1.6 Std",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "luma/ray",
        displayName: "Luma Ray",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "tencent/hunyuan-video",
        displayName: "Hunyuan Video",
        capability: AICapability.TEXT_TO_VIDEO,
      },
      {
        modelKey: "lightricks/ltx-video",
        displayName: "LTX Video",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
      },
    ];
  }

  async generateImage(req: ImageGenRequest): Promise<JobSubmitResult> {
    return this.submit(req.modelKey || "black-forest-labs/flux-1.1-pro", {
      prompt: req.prompt,
      negative_prompt: req.negativePrompt,
      width: req.width,
      height: req.height,
      aspect_ratio: req.aspectRatio,
      seed: req.seed,
      num_outputs: req.numImages,
      image: req.characterRefUrl || req.referenceImageUrls?.[0],
    });
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    return this.submit(req.modelKey || "kwaivgi/kling-v1.6-standard", {
      prompt: req.prompt,
      start_image: req.startImageUrl,
      end_image: req.endImageUrl,
      duration: req.durationSec,
      aspect_ratio: req.aspectRatio,
      seed: req.seed,
    });
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.token) throw new Error("REPLICATE_API_TOKEN not set");
    const res = await fetch(`${this.baseUrl}/predictions/${externalJobId}`, {
      headers: { Authorization: `Token ${this.token}` },
    });
    if (!res.ok)
      throw new Error(`replicate poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const status = this.mapStatus(data.status);
    const outputs = Array.isArray(data.output)
      ? data.output
      : data.output
        ? [data.output]
        : [];
    return {
      status,
      outputUrls: outputs.filter((s: any) => typeof s === "string"),
      errorMessage: data.error,
      raw: data,
    };
  }

  private async submit(
    model: string,
    input: Record<string, any>,
  ): Promise<JobSubmitResult> {
    if (!this.token) throw new Error("REPLICATE_API_TOKEN not set");
    const cleaned = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined && v !== null),
    );
    const res = await fetch(`${this.baseUrl}/models/${model}/predictions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Token ${this.token}`,
        Prefer: "wait=0",
      },
      body: JSON.stringify({ input: cleaned }),
    });
    if (!res.ok)
      throw new Error(`replicate submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      externalJobId: data.id,
      status: this.mapStatus(data.status),
      raw: data,
    };
  }

  private mapStatus(
    s: string,
  ): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED" {
    switch (s) {
      case "succeeded":
        return "SUCCEEDED";
      case "processing":
        return "RUNNING";
      case "failed":
        return "FAILED";
      case "canceled":
        return "CANCELLED";
      default:
        return "PENDING";
    }
  }
}
