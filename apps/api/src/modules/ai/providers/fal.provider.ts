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
 * fal.ai — covers Flux (image), Kling, Hailuo, Luma, Veo3, Wan, LTX (video) via one API.
 * Queue API: POST {baseUrl}/{model}/queue/submit  →  GET .../requests/{requestId}/status
 * Sync API:  POST {baseUrl}/{model}                (returns inline)
 *
 * Reference image support: pass referenceImageUrls / characterRefUrl as model-specific keys.
 * IP-Adapter & ControlNet variants live under e.g. fal-ai/flux/ip-adapter.
 */
@Injectable()
export class FalProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.IMAGE,
    AICapability.IMAGE_TO_IMAGE,
    AICapability.IMAGE_TO_VIDEO,
    AICapability.TEXT_TO_VIDEO,
  ];

  private apiKey?: string;
  private baseUrl = "https://queue.fal.run";

  constructor(private readonly config: ConfigService) {
    super("fal", "fal.ai");
    this.apiKey = this.config.get<string>("ai.fal.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      // Image
      {
        modelKey: "fal-ai/flux-pro/v1.1-ultra",
        displayName: "Flux 1.1 Pro Ultra",
        capability: AICapability.IMAGE,
        maxWidth: 2048,
        maxHeight: 2048,
      },
      {
        modelKey: "fal-ai/flux-pro/v1.1",
        displayName: "Flux 1.1 Pro",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "fal-ai/flux/dev",
        displayName: "Flux Dev",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "fal-ai/flux-lora",
        displayName: "Flux LoRA",
        capability: AICapability.IMAGE,
        supportsRefImage: true,
      },
      {
        modelKey: "fal-ai/flux-pulid",
        displayName: "Flux PuLID (face lock)",
        capability: AICapability.IMAGE,
        supportsRefImage: true,
      },
      {
        modelKey: "fal-ai/ideogram/v2",
        displayName: "Ideogram v2",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "fal-ai/recraft-v3",
        displayName: "Recraft v3",
        capability: AICapability.IMAGE,
      },
      {
        modelKey: "fal-ai/stable-diffusion-v35-large",
        displayName: "SD 3.5 Large",
        capability: AICapability.IMAGE,
      },
      // Image-to-image / edit
      {
        modelKey: "fal-ai/flux/dev/image-to-image",
        displayName: "Flux i2i",
        capability: AICapability.IMAGE_TO_IMAGE,
        supportsRefImage: true,
      },
      {
        modelKey: "fal-ai/flux-pro/v1/redux",
        displayName: "Flux Redux (style ref)",
        capability: AICapability.IMAGE_TO_IMAGE,
        supportsRefImage: true,
      },
      // Video
      {
        modelKey: "fal-ai/kling-video/v2/master/image-to-video",
        displayName: "Kling 2 Master (i2v)",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "fal-ai/kling-video/v1.6/standard/image-to-video",
        displayName: "Kling 1.6 Std (i2v)",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "fal-ai/luma-dream-machine",
        displayName: "Luma Dream Machine",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 5,
      },
      {
        modelKey: "fal-ai/luma-dream-machine/ray-2",
        displayName: "Luma Ray 2",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "fal-ai/minimax/hailuo-02/standard/image-to-video",
        displayName: "Hailuo 02 (MiniMax)",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "fal-ai/runway-gen3/turbo/image-to-video",
        displayName: "Runway Gen-3 Turbo",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 10,
      },
      {
        modelKey: "fal-ai/pixverse/v4/image-to-video",
        displayName: "PixVerse v4",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 8,
      },
      {
        modelKey: "fal-ai/veo3",
        displayName: "Google Veo 3",
        capability: AICapability.TEXT_TO_VIDEO,
        maxDurationSec: 8,
      },
      {
        modelKey: "fal-ai/wan-pro/image-to-video",
        displayName: "Wan Pro (i2v)",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
        maxDurationSec: 6,
      },
      {
        modelKey: "fal-ai/ltx-video",
        displayName: "LTX Video",
        capability: AICapability.IMAGE_TO_VIDEO,
        supportsRefImage: true,
      },
    ];
  }

  async generateImage(req: ImageGenRequest): Promise<JobSubmitResult> {
    const model = req.modelKey || "fal-ai/flux-pro/v1.1";
    const body: Record<string, any> = {
      prompt: req.prompt,
      negative_prompt: req.negativePrompt,
      num_images: req.numImages ?? 1,
      guidance_scale: req.guidanceScale,
      num_inference_steps: req.steps,
      seed: req.seed,
      image_size:
        req.aspectRatio ||
        (req.width && req.height
          ? { width: req.width, height: req.height }
          : "landscape_16_9"),
    };
    const refs = [
      req.characterRefUrl,
      req.styleRefUrl,
      ...(req.referenceImageUrls || []),
    ].filter(Boolean);
    if (refs.length) body.image_url = refs[0];
    if (req.refStrength !== undefined) body.strength = req.refStrength;
    return this.submit(model, body);
  }

  async generateVideo(req: VideoGenRequest): Promise<JobSubmitResult> {
    const model = req.modelKey || "fal-ai/kling-video/v2/master/image-to-video";
    const body: Record<string, any> = {
      prompt: req.prompt,
      duration: req.durationSec,
      aspect_ratio: req.aspectRatio,
      seed: req.seed,
    };
    if (req.startImageUrl) body.image_url = req.startImageUrl;
    if (req.endImageUrl) body.tail_image_url = req.endImageUrl;
    if (req.motionPrompt) body.motion_prompt = req.motionPrompt;
    if (req.cameraMovement) body.camera_movement = req.cameraMovement;
    return this.submit(model, body);
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    if (!this.apiKey) throw new Error("FAL_KEY not set");
    const [model, requestId] = externalJobId.split("::");
    const url = `${this.baseUrl}/${model}/requests/${requestId}`;
    const res = await fetch(url, {
      headers: { Authorization: `Key ${this.apiKey}` },
    });
    if (!res.ok) throw new Error(`fal poll ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const status = this.mapStatus(data.status);
    if (status !== "SUCCEEDED") return { status, raw: data };

    const result = data.response || (await this.fetchResult(model, requestId));
    const outputs: string[] = [];
    if (result?.images)
      outputs.push(...result.images.map((i: any) => i.url).filter(Boolean));
    if (result?.video?.url) outputs.push(result.video.url);
    if (result?.image?.url) outputs.push(result.image.url);
    return {
      status: "SUCCEEDED",
      outputUrls: outputs,
      durationSec: result?.video?.duration,
      width: result?.images?.[0]?.width || result?.video?.width,
      height: result?.images?.[0]?.height || result?.video?.height,
      raw: result,
    };
  }

  private async submit(
    model: string,
    body: Record<string, any>,
  ): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("FAL_KEY not set");
    const res = await fetch(`${this.baseUrl}/${model}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw new Error(`fal submit ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return {
      externalJobId: `${model}::${data.request_id}`,
      status: this.mapStatus(data.status) || "PENDING",
      raw: data,
    };
  }

  private async fetchResult(model: string, requestId: string) {
    const res = await fetch(
      `${this.baseUrl}/${model}/requests/${requestId}/response`,
      {
        headers: { Authorization: `Key ${this.apiKey}` },
      },
    );
    return res.ok ? res.json() : null;
  }

  private mapStatus(s: string): "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" {
    switch ((s || "").toUpperCase()) {
      case "COMPLETED":
      case "OK":
      case "SUCCEEDED":
        return "SUCCEEDED";
      case "IN_PROGRESS":
      case "RUNNING":
        return "RUNNING";
      case "FAILED":
      case "ERROR":
        return "FAILED";
      default:
        return "PENDING";
    }
  }
}
