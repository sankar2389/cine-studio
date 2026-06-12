import { Injectable } from "@nestjs/common";
import { AIRegistry } from "../ai/ai-registry.service";

interface ShotContext {
  sceneHeading: string;
  sceneContent: string;
  shotType: string;
  shotAngle: string;
  shotMovement: string;
  lensMM?: number;
  shotDescription: string;
  shotAction?: string;
  characters: {
    name: string;
    description?: string;
    visualPromptSeed?: string;
  }[];
  visualStyleRef?: string;
  projectGenre?: string[];
}

/**
 * Builds prompts for image / video generation from a shot's context.
 * Uses Claude to compose a cinematographic prompt, falls back to a template
 * if no LLM is configured.
 */
@Injectable()
export class PromptBuilderService {
  constructor(private readonly ai: AIRegistry) {}

  async buildImagePrompt(
    ctx: ShotContext,
    providerKey = "anthropic",
  ): Promise<string> {
    const provider = this.ai.get(providerKey);
    if (!provider.isConfigured() || !provider.generateText) {
      return this.templatePrompt(ctx);
    }
    const system = `You craft photorealistic cinematography prompts for image generators (Flux, SDXL).
Output ONE concise paragraph (<= 80 words). Include: subject, action, camera type/angle/lens, lighting,
mood, color grade, aspect/composition. No bullet points, no headings, no quotes.`;
    const { text } = await provider.generateText({
      system,
      prompt: `SHOT CONTEXT:
Scene: ${ctx.sceneHeading}
Shot: ${ctx.shotType} | ${ctx.shotAngle} | ${ctx.shotMovement}${ctx.lensMM ? ` | ${ctx.lensMM}mm` : ""}
Description: ${ctx.shotDescription}
${ctx.shotAction ? `Action: ${ctx.shotAction}` : ""}
Characters: ${ctx.characters.map((c) => `${c.name} (${c.visualPromptSeed || c.description || ""})`).join("; ")}
${ctx.visualStyleRef ? `Style ref: ${ctx.visualStyleRef}` : ""}
${ctx.projectGenre?.length ? `Genre: ${ctx.projectGenre.join(", ")}` : ""}

Write the prompt.`,
      maxTokens: 300,
      temperature: 0.4,
    });
    return text.trim();
  }

  async buildVideoMotionPrompt(
    ctx: ShotContext,
    providerKey = "anthropic",
  ): Promise<string> {
    const provider = this.ai.get(providerKey);
    if (!provider.isConfigured() || !provider.generateText) {
      return `${ctx.shotMovement.toLowerCase()} camera, ${ctx.shotDescription}`;
    }
    const system = `You write short motion prompts for image-to-video models (Kling, Runway, Higgsfield).
Output ONE sentence describing only what should MOVE — camera move + subject action.
Avoid describing the static scene; the image already shows it. <= 30 words.`;
    const { text } = await provider.generateText({
      system,
      prompt: `Shot: ${ctx.shotType} ${ctx.shotAngle} ${ctx.shotMovement}\nDescription: ${ctx.shotDescription}\nAction: ${ctx.shotAction || ""}\n\nWrite motion prompt.`,
      maxTokens: 100,
      temperature: 0.4,
    });
    return text.trim();
  }

  private templatePrompt(ctx: ShotContext): string {
    const parts: string[] = [];
    parts.push(`${ctx.shotType.replace("_", " ").toLowerCase()} shot,`);
    parts.push(`${ctx.shotAngle.replace("_", " ").toLowerCase()},`);
    if (ctx.lensMM) parts.push(`${ctx.lensMM}mm lens,`);
    parts.push(ctx.shotDescription);
    if (ctx.characters.length)
      parts.push(`featuring ${ctx.characters.map((c) => c.name).join(", ")}`);
    parts.push("cinematic lighting, photorealistic, film grain");
    return parts.join(" ");
  }
}
