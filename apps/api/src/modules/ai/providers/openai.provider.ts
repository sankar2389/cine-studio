import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  ImageGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
  TextGenRequest,
  TextGenResult,
} from "../types";

@Injectable()
export class OpenAIProvider extends BaseProvider {
  readonly capabilities = [AICapability.TEXT, AICapability.IMAGE];
  private apiKey?: string;

  constructor(private readonly config: ConfigService) {
    super("openai", "OpenAI");
    this.apiKey = this.config.get<string>("ai.openai.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "gpt-4.1",
        displayName: "GPT-4.1",
        capability: AICapability.TEXT,
      },
      { modelKey: "o3", displayName: "o3", capability: AICapability.TEXT },
      {
        modelKey: "gpt-image-1",
        displayName: "GPT Image 1",
        capability: AICapability.IMAGE,
        supportsRefImage: true,
        maxWidth: 1536,
        maxHeight: 1536,
      },
      {
        modelKey: "dall-e-3",
        displayName: "DALL·E 3",
        capability: AICapability.IMAGE,
        maxWidth: 1792,
        maxHeight: 1024,
      },
    ];
  }

  async generateText(req: TextGenRequest): Promise<TextGenResult> {
    if (!this.apiKey) throw new Error("OPENAI_API_KEY not set");
    const model = req.modelKey || "gpt-4.1";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: req.maxTokens ?? 4096,
        temperature: req.temperature,
        messages: [
          ...(req.system ? [{ role: "system", content: req.system }] : []),
          { role: "user", content: req.prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return { text: data.choices?.[0]?.message?.content ?? "", raw: data };
  }

  async generateImage(req: ImageGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("OPENAI_API_KEY not set");
    const model = req.modelKey || "gpt-image-1";
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt: req.prompt,
        n: req.numImages ?? 1,
        size:
          req.width && req.height ? `${req.width}x${req.height}` : "1024x1024",
      }),
    });
    if (!res.ok)
      throw new Error(`OpenAI image ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const urls = (data.data || [])
      .map((d: any) => d.url || d.b64_json)
      .filter(Boolean);
    return {
      externalJobId: `openai-${Date.now()}`,
      status: "SUCCEEDED",
      outputUrls: urls,
      raw: data,
    };
  }

  async pollJob(): Promise<JobPollResult> {
    return { status: "SUCCEEDED" };
  }
}
