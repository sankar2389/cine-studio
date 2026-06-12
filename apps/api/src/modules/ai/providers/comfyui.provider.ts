import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  ImageGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
} from "../types";
import { COMFYUI_WORKFLOWS, findWorkflow } from "./comfyui-workflows";

/**
 * ComfyUI provider — talks to a local or remote ComfyUI server via its HTTP API.
 *
 *   POST  {baseUrl}/prompt          submit a workflow
 *   GET   {baseUrl}/history/{id}    poll for completion
 *   GET   {baseUrl}/view?filename…  fetch the generated image
 *   POST  {baseUrl}/upload/image    upload reference images
 *
 * Self-hosted = free if you have a GPU. Default URL is http://127.0.0.1:8188
 * (ComfyUI's stock dev-server address). Override with COMFYUI_API_URL.
 *
 * Workflow templates live in comfyui-workflows.ts. To add your own, copy a
 * template, tweak, and add it to the COMFYUI_WORKFLOWS array.
 */
@Injectable()
export class ComfyUIProvider extends BaseProvider {
  readonly capabilities = [AICapability.IMAGE, AICapability.IMAGE_TO_IMAGE];

  private baseUrl: string;
  private apiKey?: string;
  private clientId = `cine-studio-${Math.random().toString(36).slice(2, 10)}`;

  constructor(private readonly config: ConfigService) {
    super("comfyui", "ComfyUI (local / self-hosted)");
    this.baseUrl = (
      this.config.get<string>("ai.comfyui.apiUrl") ?? "http://127.0.0.1:8188"
    ).replace(/\/$/, "");
    this.apiKey = this.config.get<string>("ai.comfyui.apiKey") || undefined;
  }

  /**
   * "Configured" here just means we have a URL to try. The actual server may
   * or may not be reachable — we don't probe at startup. If it's down, the
   * first call will throw a useful error.
   */
  isConfigured() {
    return !!this.baseUrl;
  }

  listModels(): ProviderModel[] {
    return COMFYUI_WORKFLOWS.map((w) => ({
      modelKey: w.modelKey,
      displayName: w.displayName,
      capability: AICapability.IMAGE,
      supportsRefImage: !!w.requiresRefImage,
      maxWidth: 2048,
      maxHeight: 2048,
      pricingUsdPerCall: 0,
    }));
  }

  async generateImage(req: ImageGenRequest): Promise<JobSubmitResult> {
    const wf = findWorkflow(req.modelKey) ?? COMFYUI_WORKFLOWS[1]; // default Flux Schnell

    // If the workflow needs a reference image, upload it to ComfyUI first so it
    // can reference it by filename in the LoadImage node.
    let refFilename: string | undefined;
    if (wf.requiresRefImage) {
      const refUrl =
        req.characterRefUrl ?? req.styleRefUrl ?? req.referenceImageUrls?.[0];
      if (!refUrl) {
        throw new Error(
          `Workflow "${wf.modelKey}" requires a reference image (characterRefUrl / styleRefUrl)`,
        );
      }
      refFilename = await this.uploadReferenceImage(refUrl);
    }

    const graph = this.substitutePlaceholders(wf.graph, {
      PROMPT: req.prompt ?? "",
      NEGATIVE: req.negativePrompt ?? "",
      SEED: String(req.seed ?? Math.floor(this.deterministicSeed())),
      WIDTH: String(req.width ?? this.aspectToWidth(req.aspectRatio)),
      HEIGHT: String(req.height ?? this.aspectToHeight(req.aspectRatio)),
      REF_IMAGE: refFilename ?? "",
    });

    const res = await fetch(`${this.baseUrl}/prompt`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ prompt: graph, client_id: this.clientId }),
    });
    if (!res.ok) {
      throw new Error(
        `ComfyUI ${res.status}: ${(await res.text()).slice(0, 400)}`,
      );
    }
    const data: any = await res.json();
    if (data.error)
      throw new Error(
        `ComfyUI rejected workflow: ${JSON.stringify(data.error).slice(0, 400)}`,
      );
    if (!data.prompt_id)
      throw new Error(
        `ComfyUI returned no prompt_id: ${JSON.stringify(data).slice(0, 200)}`,
      );

    return { externalJobId: data.prompt_id, status: "PENDING", raw: data };
  }

  async pollJob(externalJobId: string): Promise<JobPollResult> {
    const res = await fetch(`${this.baseUrl}/history/${externalJobId}`, {
      headers: this.headers(),
    });
    if (!res.ok)
      throw new Error(
        `ComfyUI poll ${res.status}: ${(await res.text()).slice(0, 200)}`,
      );
    const data: any = await res.json();
    const entry = data[externalJobId];
    if (!entry) return { status: "RUNNING" };

    const status = entry.status;
    if (status?.status_str === "error") {
      const msg = JSON.stringify(status.messages?.slice(-3) ?? status).slice(
        0,
        400,
      );
      return { status: "FAILED", errorMessage: msg };
    }
    if (!status?.completed) return { status: "RUNNING" };

    // Walk outputs to find SaveImage nodes
    const urls: string[] = [];
    for (const nodeId of Object.keys(entry.outputs ?? {})) {
      const out = entry.outputs[nodeId];
      for (const img of out.images ?? []) {
        const params = new URLSearchParams({
          filename: img.filename,
          type: img.type ?? "output",
          subfolder: img.subfolder ?? "",
        });
        urls.push(`${this.baseUrl}/view?${params.toString()}`);
      }
    }
    if (!urls.length)
      return {
        status: "FAILED",
        errorMessage: "ComfyUI completed but produced no images",
      };

    return { status: "SUCCEEDED", outputUrls: urls, raw: entry };
  }

  // ===== helpers =====

  private headers(): Record<string, string> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) h["Authorization"] = `Bearer ${this.apiKey}`;
    return h;
  }

  private async uploadReferenceImage(url: string): Promise<string> {
    const imgRes = await fetch(url);
    if (!imgRes.ok)
      throw new Error(`Couldn't fetch reference image: ${imgRes.status}`);
    const blob = await imgRes.blob();
    const fd = new FormData();
    fd.append("image", blob, `ref-${Date.now()}.png`);
    const up = await fetch(`${this.baseUrl}/upload/image`, {
      method: "POST",
      body: fd,
      headers: this.apiKey
        ? { Authorization: `Bearer ${this.apiKey}` }
        : undefined,
    });
    if (!up.ok)
      throw new Error(
        `ComfyUI upload ${up.status}: ${(await up.text()).slice(0, 200)}`,
      );
    const data: any = await up.json();
    return data.name;
  }

  /**
   * Walk the workflow graph and replace `{{TOKEN}}` substrings in any string-valued
   * input. Integer placeholders (seed/width/height) are coerced to Number.
   */
  private substitutePlaceholders(
    graph: any,
    vars: Record<string, string>,
  ): any {
    const cloned = JSON.parse(JSON.stringify(graph));
    for (const nodeId of Object.keys(cloned)) {
      const inputs = cloned[nodeId].inputs;
      for (const k of Object.keys(inputs)) {
        const v = inputs[k];
        if (typeof v === "string") {
          let out = v;
          for (const [token, val] of Object.entries(vars)) {
            out = out.split(`{{${token}}}`).join(val);
          }
          // Coerce known numeric inputs
          if (
            /^(seed|noise_seed|steps|cfg|width|height|batch_size)$/.test(k) &&
            /^-?\d+(\.\d+)?$/.test(out)
          ) {
            inputs[k] = Number(out);
          } else {
            inputs[k] = out;
          }
        }
      }
    }
    return cloned;
  }

  /** Avoids Math.random() so workflow IDs stay stable for cache-friendly polling. */
  private deterministicSeed(): number {
    return Number(BigInt.asUintN(32, BigInt(Math.floor(Date.now() / 1000))));
  }

  private aspectToWidth(aspect?: string): number {
    if (!aspect) return 1024;
    const [a, b] = aspect.split(":").map(Number);
    if (!a || !b) return 1024;
    return a >= b ? 1024 : Math.round((1024 * a) / b);
  }
  private aspectToHeight(aspect?: string): number {
    if (!aspect) return 1024;
    const [a, b] = aspect.split(":").map(Number);
    if (!a || !b) return 1024;
    return a >= b ? Math.round((1024 * b) / a) : 1024;
  }
}
