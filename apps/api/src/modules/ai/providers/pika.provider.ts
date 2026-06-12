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
 * Pika Labs — text-to-video, image-to-video, "pikaffects".
 */
@Injectable()
export class PikaProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];
  private apiKey?: string;
  private baseUrl = "https://api.pika.art/v1";

  constructor(private readonly config: ConfigService) {
    super("pika", "Pika");
    this.apiKey = this.config.get<string>("ai.pika.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "pika-2.2",
        displayName: "Pika 2.2",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "pika-2.1",
        displayName: "Pika 2.1",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "pika-1.5",
        displayName: "Pika 1.5",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 4,
      },
    ];
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("PIKA_API_KEY not set");
    const body: any = {
      model: req.modelKey || "pika-2.2",
      promptText: req.prompt,
      seed: req.seed,
      aspectRatio: req.aspectRatio || "16:9",
      duration: req.durationSec ?? 5,
    };
    if (req.startImageUrl) body.image = req.startImageUrl;
    const res = await fetch(
      `${this.baseUrl}/generate/${req.startImageUrl ? "image" : "text"}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok)
      throw new Error(`pika submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      externalJobId: data.video_id || data.id,
      status: "PENDING",
      raw: data,
    };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("PIKA_API_KEY not set");
    const res = await fetch(`${this.baseUrl}/videos/${externalJobId}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (!res.ok)
      throw new Error(`pika poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      status:
        data.status === "finished"
          ? "SUCCEEDED"
          : data.status === "failed"
            ? "FAILED"
            : "RUNNING",
      outputUrls: data.url ? [data.url] : [],
      raw: data,
    };
  }
}
