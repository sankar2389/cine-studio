import Anthropic from "@anthropic-ai/sdk";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import { ProviderModel, TextGenRequest, TextGenResult } from "../types";

@Injectable()
export class AnthropicProvider extends BaseProvider {
  readonly capabilities = [AICapability.TEXT];
  private client?: Anthropic;

  constructor(private readonly config: ConfigService) {
    super("anthropic", "Anthropic Claude");
    const apiKey = this.config.get<string>("ai.anthropic.apiKey");
    if (apiKey) this.client = new Anthropic({ apiKey });
  }

  isConfigured() {
    return !!this.client;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "claude-opus-4-7",
        displayName: "Claude Opus 4.7",
        capability: AICapability.TEXT,
      },
      {
        modelKey: "claude-sonnet-4-6",
        displayName: "Claude Sonnet 4.6",
        capability: AICapability.TEXT,
      },
      {
        modelKey: "claude-haiku-4-5",
        displayName: "Claude Haiku 4.5",
        capability: AICapability.TEXT,
      },
    ];
  }

  async generateText(req: TextGenRequest): Promise<TextGenResult> {
    if (!this.client) throw new Error("Anthropic API key not configured");
    const model = req.modelKey || "claude-sonnet-4-6";
    const res = await this.client.messages.create({
      model,
      max_tokens: req.maxTokens ?? 4096,
      temperature: req.temperature,
      system: req.system,
      messages: [{ role: "user", content: req.prompt }],
    });
    const text = res.content
      .filter((c: any) => c.type === "text")
      .map((c: any) => c.text)
      .join("\n");
    return { text, raw: res };
  }
}
