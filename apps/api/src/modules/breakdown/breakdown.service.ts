import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { BreakdownCategory } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";

interface ExtractedElement {
  category: BreakdownCategory;
  name: string;
  description?: string;
  quantity?: number;
}

interface ExtractedScene {
  sceneNumber: string;
  characters: { name: string; description?: string }[];
  elements: ExtractedElement[];
  oneLineSummary?: string;
  estimatedDurationSec?: number;
}

@Injectable()
export class BreakdownService {
  private readonly logger = new Logger(BreakdownService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
  ) {}

  /**
   * Runs Claude across project scenes and persists extracted Characters, BreakdownElements,
   * SceneBreakdown links, and a per-scene summary.
   */
  async extractForProject(
    projectId: string,
    opts: { providerKey?: string; modelKey?: string } = {},
  ) {
    const scenes = await this.prisma.scene.findMany({
      where: { projectId },
      orderBy: { orderIndex: "asc" },
    });
    if (!scenes.length) throw new NotFoundException("No scenes to break down");

    const provider = this.ai.get(opts.providerKey || "anthropic");
    if (!provider.generateText)
      throw new Error("Selected provider does not support text generation");

    const system = `You are a film script breakdown assistant. For each scene, extract:
- characters (speaking + non-speaking, with brief description)
- props, wardrobe, vehicles, animals, set dressing, sfx, vfx, weapons, stunts (use exact category)
- a one-line summary (<= 18 words)
- estimated duration in seconds (typical 1 page = 60s; use line count heuristic)
Return STRICT JSON. Do not include explanations.`;

    const schemaHint = `Schema:
{
  "scenes": [
    {
      "sceneNumber": string,
      "oneLineSummary": string,
      "estimatedDurationSec": number,
      "characters": [{ "name": string, "description": string }],
      "elements": [{ "category": "PROPS|WARDROBE|VEHICLES|ANIMALS|SET_DRESSING|SPECIAL_EFFECTS|VISUAL_EFFECTS|WEAPONS|STUNTS|EXTRAS|MAKEUP|HAIR|GREENERY|SOUND_EFFECTS|MUSIC|CAMERA|LIGHTING|GRIP|OTHER", "name": string, "description": string, "quantity": number }]
    }
  ]
}`;

    const batchSize = 8;
    const allExtracted: ExtractedScene[] = [];
    for (let i = 0; i < scenes.length; i += batchSize) {
      const batch = scenes.slice(i, i + batchSize);
      const userPrompt =
        `${schemaHint}\n\nSCENES:\n` +
        batch
          .map(
            (s) =>
              `=== Scene ${s.sceneNumber} — ${s.heading} ===\n${s.content}`,
          )
          .join("\n\n");

      const { text } = await provider.generateText({
        modelKey: opts.modelKey,
        system,
        prompt: userPrompt,
        maxTokens: 8000,
        temperature: 0.2,
      });
      const parsed = this.safeJson(text);
      if (parsed?.scenes) allExtracted.push(...parsed.scenes);
    }

    await this.persistExtraction(projectId, scenes, allExtracted);
    return { scenesProcessed: scenes.length, extracted: allExtracted.length };
  }

  private safeJson(s: string): any {
    const trimmed = s
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```\s*$/i, "");
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  private async persistExtraction(
    projectId: string,
    scenes: { id: string; sceneNumber: string }[],
    extracted: ExtractedScene[],
  ) {
    const bySceneNumber = new Map(scenes.map((s) => [s.sceneNumber, s.id]));

    for (const ex of extracted) {
      const sceneId = bySceneNumber.get(ex.sceneNumber);
      if (!sceneId) continue;

      await this.prisma.scene.update({
        where: { id: sceneId },
        data: {
          summary: ex.oneLineSummary,
          estimatedDurationSec: ex.estimatedDurationSec,
        },
      });

      for (const ch of ex.characters || []) {
        await this.prisma.character.upsert({
          where: { projectId_name: { projectId, name: ch.name } },
          create: { projectId, name: ch.name, description: ch.description },
          update: ch.description ? { description: ch.description } : {},
        });
      }

      for (const el of ex.elements || []) {
        const element = await this.prisma.breakdownElement.upsert({
          where: {
            projectId_category_name: {
              projectId,
              category: el.category,
              name: el.name,
            },
          },
          create: {
            projectId,
            category: el.category,
            name: el.name,
            description: el.description,
          },
          update: el.description ? { description: el.description } : {},
        });
        await this.prisma.sceneBreakdown.upsert({
          where: { sceneId_elementId: { sceneId, elementId: element.id } },
          create: {
            sceneId,
            elementId: element.id,
            quantity: el.quantity ?? 1,
          },
          update: { quantity: el.quantity ?? 1 },
        });
      }
    }
  }

  async getForProject(projectId: string) {
    const [characters, elements, scenes] = await Promise.all([
      this.prisma.character.findMany({ where: { projectId } }),
      this.prisma.breakdownElement.findMany({ where: { projectId } }),
      this.prisma.scene.findMany({
        where: { projectId },
        include: { breakdowns: { include: { element: true } } },
        orderBy: { orderIndex: "asc" },
      }),
    ]);
    return { characters, elements, scenes };
  }
}
