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
 * Higgsfield — motion-controlled image-to-video. Famous for "camera preset" library
 * (Bullet Time, Crash Zoom, Vertigo, Arc, etc.). Set via VideoGenRequest.cameraMovement.
 * Endpoint shape below assumes typical async-queue pattern; adjust when key + docs land.
 */
@Injectable()
export class HiggsfieldProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE_TO_VIDEO];
  private apiKey?: string;
  private baseUrl = "https://api.higgsfield.ai/v1";

  constructor(private readonly config: ConfigService) {
    super("higgsfield", "Higgsfield");
    this.apiKey = this.config.get<string>("ai.higgsfield.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "higgsfield-soul",
        displayName: "Higgsfield Soul",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        supportsMotion: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "higgsfield-lite",
        displayName: "Higgsfield Lite",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        supportsMotion: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "higgsfield-mix",
        displayName: "Higgsfield Mix (multi-motion)",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        supportsMotion: true,
        maxDurationSec: 5,
      },
    ];
  }

  /** Canonical Higgsfield camera presets — surfaced in UI as a select. */
  static cameraPresets = [
    "bullet_time",
    "crash_zoom_in",
    "crash_zoom_out",
    "vertigo",
    "arc_left",
    "arc_right",
    "dolly_in",
    "dolly_out",
    "crane_up",
    "crane_down",
    "whip_pan",
    "fpv_drone",
    "orbit",
    "parallax",
    "snorricam",
    "dutch_in",
    "static",
  ];

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("HIGGSFIELD_API_KEY not set");
    if (!req.startImageUrl)
      throw new Error("Higgsfield requires startImageUrl");
    const body = {
      model: req.modelKey || "higgsfield-soul",
      image_url: req.startImageUrl,
      prompt: req.prompt,
      motion: req.cameraMovement, // canonical preset key
      motion_prompt: req.motionPrompt,
      duration: req.durationSec ?? 5,
      aspect_ratio: req.aspectRatio || "16:9",
      seed: req.seed,
    };
    const res = await fetch(`${this.baseUrl}/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw new Error(`higgsfield submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      externalJobId: data.id || data.job_id,
      status: "PENDING",
      raw: data,
    };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("HIGGSFIELD_API_KEY not set");
    const res = await fetch(`${this.baseUrl}/generations/${externalJobId}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (!res.ok)
      throw new Error(`higgsfield poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const status = this.mapStatus(data.status);
    return {
      status,
      outputUrls: data.video_url ? [data.video_url] : [],
      errorMessage: data.error,
      raw: data,
    };
  }

  private mapStatus(s: string): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" {
    const v = (s || "").toLowerCase();
    if (v === "completed" || v === "succeeded") return "SUCCEEDED";
    if (v === "running" || v === "processing") return "RUNNING";
    if (v === "failed" || v === "error") return "FAILED";
    return "PENDING";
  }
}
