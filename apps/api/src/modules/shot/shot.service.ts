import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";

interface ShotSuggestion {
  shotNumber: string;
  type: string;
  angle: string;
  movement: string;
  lensMM?: number;
  description: string;
  action?: string;
  durationSec?: number;
}

@Injectable()
export class ShotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
  ) {}

  async listForScene(sceneId: string) {
    return this.prisma.shot.findMany({
      where: { sceneId },
      orderBy: { orderIndex: "asc" },
      include: {
        storyboards: { orderBy: { variantIndex: "asc" } },
        videoClips: true,
      },
    });
  }

  async listForProject(projectId: string) {
    return this.prisma.shot.findMany({
      where: { projectId },
      orderBy: [{ scene: { orderIndex: "asc" } }, { orderIndex: "asc" }],
      include: { scene: true, storyboards: true, videoClips: true },
    });
  }

  async generateForScene(
    sceneId: string,
    opts: {
      providerKey?: string;
      modelKey?: string;
      targetShots?: number;
    } = {},
  ) {
    const scene = await this.prisma.scene.findUnique({
      where: { id: sceneId },
      include: { project: true, breakdowns: { include: { element: true } } },
    });
    if (!scene) throw new NotFoundException("Scene not found");

    const provider = this.ai.get(opts.providerKey || "anthropic");
    if (!provider.generateText)
      throw new Error("Provider has no text generation");

    const target =
      opts.targetShots ||
      Math.max(4, Math.ceil((scene.estimatedDurationSec ?? 60) / 8));

    const characters = await this.prisma.character.findMany({
      where: { projectId: scene.projectId },
    });

    const system = `You are a cinematographer planning a shot list. Output STRICT JSON.
Use these enum values:
- type: EXTREME_WIDE | WIDE | FULL | MEDIUM_WIDE | MEDIUM | MEDIUM_CLOSE | CLOSE_UP | EXTREME_CLOSE_UP | POV | OVER_THE_SHOULDER | TWO_SHOT | GROUP | INSERT | CUTAWAY | AERIAL
- angle: EYE_LEVEL | HIGH_ANGLE | LOW_ANGLE | DUTCH | BIRDS_EYE | WORMS_EYE | OVER_HEAD
- movement: STATIC | PAN | TILT | DOLLY | TRUCK | CRANE | HANDHELD | STEADICAM | GIMBAL | ZOOM | ARC | WHIP_PAN
Aim for ${target} shots that cover the scene's beats. Include action and dialog cues.`;

    const userPrompt = `SCENE ${scene.sceneNumber} — ${scene.heading}\n\n${scene.content}\n\nCHARACTERS: ${characters.map((c) => c.name).join(", ")}\n\nReturn: { "shots": [{ "shotNumber": "1", "type": "...", "angle": "...", "movement": "...", "lensMM": 35, "description": "...", "action": "...", "durationSec": 4 }] }`;

    const { text } = await provider.generateText({
      modelKey: opts.modelKey,
      system,
      prompt: userPrompt,
      maxTokens: 4000,
      temperature: 0.3,
    });

    const parsed = this.safeJson(text);
    const shots: ShotSuggestion[] = parsed?.shots || [];

    await this.prisma.shot.deleteMany({ where: { sceneId } });
    await this.prisma.shot.createMany({
      data: shots.map((s, idx) => ({
        projectId: scene.projectId,
        sceneId,
        shotNumber: s.shotNumber || `${idx + 1}`,
        orderIndex: idx,
        type: (s.type as any) || "MEDIUM",
        angle: (s.angle as any) || "EYE_LEVEL",
        movement: (s.movement as any) || "STATIC",
        lensMM: s.lensMM,
        description: s.description,
        action: s.action,
        durationSec: s.durationSec,
      })),
    });

    return this.listForScene(sceneId);
  }

  private safeJson(s: string): any {
    const t = s
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```\s*$/i, "");
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  }
}
