import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
  VideoGenRequest,
} from "../types";

/**
 * Luma AI — Dream Machine / Ray 2 — image-to-video, text-to-video, keyframe interpolation.
 * https://docs.lumalabs.ai/reference/generate-video
 */
@Injectable()
export class LumaProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];
  private apiKey?: string;
  private baseUrl = "https://api.lumalabs.ai/dream-machine/v1";

  constructor(private readonly config: ConfigService) {
    super("luma", "Luma AI");
    this.apiKey = this.config.get<string>("ai.luma.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "ray-2",
        displayName: "Ray 2",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 9,
      },
      {
        modelKey: "ray-1-6",
        displayName: "Ray 1.6",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "photon-1",
        displayName: "Photon (image)",
        capability: AICapability.IMAGE,
      },
    ];
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("LUMA_API_KEY not set");
    const body: Record<string, any> = {
      model: req.modelKey || "ray-2",
      prompt: req.prompt,
      aspect_ratio: req.aspectRatio || "16:9",
      duration: req.durationSec ? `${req.durationSec}s` : "5s",
      loop: req.loop,
    };
    const keyframes: any = {};
    if (req.startImageUrl)
      keyframes.frame0 = { type: "image", url: req.startImageUrl };
    if (req.endImageUrl)
      keyframes.frame1 = { type: "image", url: req.endImageUrl };
    if (Object.keys(keyframes).length) body.keyframes = keyframes;

    const res = await fetch(`${this.baseUrl}/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw new Error(`luma submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return { externalJobId: data.id, status: "PENDING", raw: data };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("LUMA_API_KEY not set");
    const res = await fetch(`${this.baseUrl}/generations/${externalJobId}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (!res.ok)
      throw new Error(`luma poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const status = this.mapStatus(data.state);
    const outputs: string[] = [];
    if (data.assets?.video) outputs.push(data.assets.video);
    if (data.assets?.image) outputs.push(data.assets.image);
    return {
      status,
      outputUrls: outputs,
      errorMessage: data.failure_reason,
      raw: data,
    };
  }

  private mapStatus(s: string): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" {
    switch (s) {
      case "completed":
        return "SUCCEEDED";
      case "dreaming":
        return "RUNNING";
      case "failed":
        return "FAILED";
      default:
        return "PENDING";
    }
  }
}
