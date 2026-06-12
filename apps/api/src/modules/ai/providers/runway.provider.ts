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
 * Runway ML — Gen-3/Gen-4 image-to-video.
 * https://docs.dev.runwayml.com/
 */
@Injectable()
export class RunwayProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
    AICapability.VIDEO_TO_VIDEO,
  ];
  private apiKey?: string;
  private baseUrl = "https://api.dev.runwayml.com/v1";

  constructor(private readonly config: ConfigService) {
    super("runway", "Runway");
    this.apiKey = this.config.get<string>("ai.runway.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "gen3a_turbo",
        displayName: "Gen-3 Alpha Turbo",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "gen3a",
        displayName: "Gen-3 Alpha",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "gen4_turbo",
        displayName: "Gen-4 Turbo",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
    ];
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("RUNWAY_API_KEY not set");
    if (!req.startImageUrl) throw new Error("Runway requires a startImageUrl");
    const body = {
      model: req.modelKey || "gen3a_turbo",
      promptImage: req.startImageUrl,
      promptText: req.prompt,
      duration: req.durationSec ?? 5,
      ratio: req.aspectRatio || "1280:720",
      seed: req.seed,
    };
    const res = await fetch(`${this.baseUrl}/image_to_video`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        "X-Runway-Version": "2024-11-06",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw new Error(`runway submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return { externalJobId: data.id, status: "PENDING", raw: data };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("RUNWAY_API_KEY not set");
    const res = await fetch(`${this.baseUrl}/tasks/${externalJobId}`, {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "X-Runway-Version": "2024-11-06",
      },
    });
    if (!res.ok)
      throw new Error(`runway poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const status = this.mapStatus(data.status);
    return {
      status,
      outputUrls: data.output || [],
      errorMessage: data.failure || data.failureCode,
      raw: data,
    };
  }

  private mapStatus(
    s: string,
  ): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED" {
    switch ((s || "").toUpperCase()) {
      case "SUCCEEDED":
        return "SUCCEEDED";
      case "RUNNING":
        return "RUNNING";
      case "FAILED":
        return "FAILED";
      case "CANCELLED":
        return "CANCELLED";
      default:
        return "PENDING";
    }
  }
}
