import { Injectable } from "@nestjs/common";
import type { Character, Project, Scene, Shot } from "@prisma/client";
import type { CharacterBible } from "@cine-studio/shared-ai";
import { AIRegistry } from "../ai/ai-registry.service";
import { CharacterBibleService } from "../character/character-bible.service";

/**
 * PromptCompilerService — layered prompt assembly for image & video gen.
 *
 * Replaces the old monolithic prompt builder. Each shot's image prompt is the
 * composition of 5 named layers, in this order:
 *
 *   1. SUBJECT      — characters + their bible fragments
 *   2. ACTION       — what's happening in this shot
 *   3. ENVIRONMENT  — scene location + time of day
 *   4. CINEMATOGRAPHY — shot type, angle, movement, lens
 *   5. STYLE        — project visual style ref + lighting bible
 *
 * Each layer is editable independently (the UI surfaces them as separate
 * fields). The final prompt is `layers.join(' · ')` plus the project's style
 * tail. Inspired by moyin-creator/prompt-compiler.ts and codeywood's SKILL
 * model.
 */
export interface PromptLayers {
  subject: string;
  action: string;
  environment: string;
  cinematography: string;
  style: string;
}

export interface CompiledPrompt {
  layers: PromptLayers;
  finalPrompt: string;
  referenceUrls: string[];
}

interface ImageCompileContext {
  shot: Shot;
  scene: Scene;
  project: Project;
  characters: Character[];
}

@Injectable()
export class PromptCompilerService {
  constructor(
    private readonly ai: AIRegistry,
    private readonly bible: CharacterBibleService,
  ) {}

  /**
   * Compile a fully assembled image prompt from a shot + scene + characters.
   * No LLM call needed — this is deterministic so prompts are reproducible.
   */
  compileImage(ctx: ImageCompileContext): CompiledPrompt {
    const characters = ctx.characters.filter((c) =>
      ctx.shot.characterIds.includes(c.id),
    );
    const characterSubjects = characters.length
      ? characters
      : ctx.characters.slice(0, 2);

    const subject = this.layerSubject(characterSubjects);
    const action = this.layerAction(ctx.shot);
    const environment = this.layerEnvironment(ctx.scene);
    const cinematography = this.layerCinematography(ctx.shot);
    const style = this.layerStyle(ctx.project, characterSubjects);

    const layers: PromptLayers = {
      subject,
      action,
      environment,
      cinematography,
      style,
    };
    const finalPrompt = [subject, action, environment, cinematography, style]
      .filter(Boolean)
      .join(" · ");

    const referenceUrls = Array.from(
      new Set([
        ...(ctx.project.visualStyleRef ? [ctx.project.visualStyleRef] : []),
        ...characterSubjects.flatMap((c) => this.bible.referenceUrls(c)),
      ]),
    ).slice(0, 4);

    return { layers, finalPrompt, referenceUrls };
  }

  /**
   * Compile a motion prompt for image-to-video models — what should MOVE.
   * Avoid re-describing the static scene; that's already in the start image.
   */
  compileVideoMotion(ctx: ImageCompileContext): string {
    const movement = ctx.shot.movement.toLowerCase().replace(/_/g, " ");
    const action =
      ctx.shot.action?.trim() || ctx.shot.description.split(/\.|,/)[0]?.trim();
    const parts = [`${movement} camera`];
    if (action) parts.push(action);
    return parts.join("; ");
  }

  /** Use Claude to suggest stronger phrasing for any single layer. */
  async refineLayerWithLLM(
    layerName: keyof PromptLayers,
    currentText: string,
    providerKey = "anthropic",
  ): Promise<string> {
    const provider = this.ai.get(providerKey);
    if (!provider.generateText || !provider.isConfigured()) return currentText;
    const system = `You polish individual layers of a cinematographic image prompt.
Output ONE concise phrase under 25 words. No headings, no quotes.`;
    const { text } = await provider.generateText({
      system,
      prompt: `Layer: ${layerName}\nCurrent: ${currentText}\n\nReturn a stronger version of just this layer.`,
      maxTokens: 80,
      temperature: 0.5,
    });
    return text.trim() || currentText;
  }

  // ============== Layer builders ==============

  private layerSubject(characters: Character[]): string {
    if (!characters.length) return "subject in frame";
    return characters
      .slice(0, 3) // > 3 characters in one frame is rare; keeps prompt focused
      .map((c) => this.bible.promptFragment(c))
      .join("; ");
  }

  private layerAction(shot: Shot): string {
    const a = shot.action?.trim();
    if (a) return a;
    return shot.description.split(/\n/)[0].trim();
  }

  private layerEnvironment(scene: Scene): string {
    const tod =
      scene.timeOfDay !== "UNSPECIFIED"
        ? scene.timeOfDay.toLowerCase().replace("_", " ")
        : "";
    const intExt =
      scene.intExt === "INT"
        ? "interior"
        : scene.intExt === "EXT"
          ? "exterior"
          : "interior/exterior";
    return [intExt, scene.locationLabel.toLowerCase(), tod]
      .filter(Boolean)
      .join(", ");
  }

  private layerCinematography(shot: Shot): string {
    const parts: string[] = [];
    parts.push(`${shot.type.toLowerCase().replace(/_/g, " ")} shot`);
    parts.push(shot.angle.toLowerCase().replace(/_/g, " "));
    if (shot.movement !== "STATIC")
      parts.push(`${shot.movement.toLowerCase().replace(/_/g, " ")} movement`);
    if (shot.lensMM) parts.push(`${shot.lensMM}mm lens`);
    return parts.join(", ");
  }

  private layerStyle(project: Project, characters: Character[]): string {
    const parts: string[] = [];
    if (project.genre.length) parts.push(`${project.genre.join("/")} genre`);
    const lighting = this.bible.lightingHint(characters);
    if (lighting) parts.push(lighting);
    parts.push("cinematic, photorealistic, film grain");
    // Style from any character's bible (last wins, like a CSS cascade)
    for (let i = characters.length - 1; i >= 0; i--) {
      const s = (characters[i].visualIdentity as CharacterBible | null)?.style
        ?.description;
      if (s) {
        parts.push(s);
        break;
      }
    }
    return parts.join(", ");
  }
}
