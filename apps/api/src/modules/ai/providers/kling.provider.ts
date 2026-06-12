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
 * Kling (Kuaishou) — direct API.
 * Most users will hit Kling via fal.ai or replicate; this is for users with direct Kling access.
 */
@Injectable()
export class KlingProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];
  private apiKey?: string;
  private baseUrl = "https://api.klingai.com/v1";

  constructor(private readonly config: ConfigService) {
    super("kling", "Kling AI");
    this.apiKey = this.config.get<string>("ai.kling.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "kling-v2-master",
        displayName: "Kling 2 Master",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "kling-v1.6-pro",
        displayName: "Kling 1.6 Pro",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "kling-v1.6-std",
        displayName: "Kling 1.6 Std",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
    ];
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("KLING_API_KEY not set");
    const body: any = {
      model: req.modelKey || "kling-v2-master",
      prompt: req.prompt,
      duration: String(req.durationSec ?? 5),
      aspect_ratio: req.aspectRatio || "16:9",
      cfg_scale: 0.5,
    };
    if (req.startImageUrl) body.image = req.startImageUrl;
    if (req.endImageUrl) body.image_tail = req.endImageUrl;

    const endpoint = req.startImageUrl
      ? "videos/image2video"
      : "videos/text2video";
    const res = await fetch(`${this.baseUrl}/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw new Error(`kling submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      externalJobId: data.data?.task_id || data.task_id,
      status: "PENDING",
      raw: data,
    };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("KLING_API_KEY not set");
    const res = await fetch(
      `${this.baseUrl}/videos/image2video/${externalJobId}`,
      {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      },
    );
    if (!res.ok)
      throw new Error(`kling poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const taskStatus = data.data?.task_status;
    const videos = data.data?.task_result?.videos || [];
    return {
      status: this.mapStatus(taskStatus),
      outputUrls: videos.map((v: any) => v.url).filter(Boolean),
      durationSec: videos[0]?.duration,
      raw: data,
    };
  }

  private mapStatus(s: string): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" {
    switch ((s || "").toLowerCase()) {
      case "succeed":
        return "SUCCEEDED";
      case "processing":
        return "RUNNING";
      case "failed":
        return "FAILED";
      default:
        return "PENDING";
    }
  }
}
