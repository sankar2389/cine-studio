import { Injectable, NotFoundException } from "@nestjs/common";
import { GenerationStatus } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";
import { PromptCompilerService } from "./prompt-compiler.service";
import { AIJobService } from "../ai-worker/ai-job.service";
import { CharacterBibleService } from "../character/character-bible.service";

interface GenerateRequest {
  shotId: string;
  providerKey?: string;
  modelKey?: string;
  numVariants?: number;
  aspectRatio?: string;
  width?: number;
  height?: number;
  referenceImageUrls?: string[];
  characterRefUrl?: string;
  styleRefUrl?: string;
  refStrength?: number;
  promptOverride?: string;
  negativePrompt?: string;
  seed?: number;
  /** Tier-1 character bible — overrides the compiler's auto-included bible if true. */
  useBible?: boolean;
}

@Injectable()
export class StoryboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
    private readonly compiler: PromptCompilerService,
    private readonly bible: CharacterBibleService,
    private readonly jobs: AIJobService,
  ) {}

  /**
   * List storyboards for a shot. Variants stay forever — `variantIndex` is the
   * stable ordering, `isSelected` marks the active one. The UI shows them as
   * a horizontal strip so users can revert / compare.
   */
  listForShot(shotId: string) {
    return this.prisma.storyboard.findMany({
      where: { shotId },
      orderBy: { variantIndex: "asc" },
      include: {
        job: { select: { id: true, status: true, externalJobId: true } },
      },
    });
  }

  /** Preview the prompt that will be sent, without spending a generation. */
  async previewPrompt(shotId: string) {
    const shot = await this.prisma.shot.findUnique({
      where: { id: shotId },
      include: { scene: true, project: true },
    });
    if (!shot) throw new NotFoundException("Shot not found");
    const characters = await this.prisma.character.findMany({
      where: shot.characterIds.length
        ? { id: { in: shot.characterIds } }
        : { projectId: shot.projectId },
    });
    return this.compiler.compileImage({
      shot,
      scene: shot.scene,
      project: shot.project,
      characters,
    });
  }

  /**
   * Persist Storyboard + AIJob rows in PENDING, then enqueue the submit job.
   *
   * Versioning: NEVER overwrites existing variants. `variantIndex` is the
   * highest existing index + 1, so regenerating just adds another candidate.
   */
  async generate(userId: string, req: GenerateRequest) {
    const shot = await this.prisma.shot.findUnique({
      where: { id: req.shotId },
      include: { scene: true, project: true },
    });
    if (!shot) throw new NotFoundException("Shot not found");

    const characters = await this.prisma.character.findMany({
      where: shot.characterIds.length
        ? { id: { in: shot.characterIds } }
        : { projectId: shot.projectId },
    });

    let prompt: string;
    let bibleRefUrls: string[] = [];
    if (req.promptOverride) {
      prompt = req.promptOverride;
    } else {
      const compiled = this.compiler.compileImage({
        shot,
        scene: shot.scene,
        project: shot.project,
        characters,
      });
      prompt = compiled.finalPrompt;
      bibleRefUrls = compiled.referenceUrls;
    }

    const providerKey = req.providerKey || "fal";
    const provider = this.ai.get(providerKey);
    if (!provider.generateImage)
      throw new Error(`${providerKey} cannot generate images`);

    const providerRow = await this.prisma.aIProvider.upsert({
      where: { key: provider.key },
      create: {
        key: provider.key,
        displayName: provider.displayName,
        capabilities: provider.capabilities,
      },
      update: {
        displayName: provider.displayName,
        capabilities: provider.capabilities,
      },
    });

    // Find the next variant index — preserve all prior versions.
    const existing = await this.prisma.storyboard.findFirst({
      where: { shotId: shot.id },
      orderBy: { variantIndex: "desc" },
      select: { variantIndex: true },
    });
    let nextVariant = (existing?.variantIndex ?? -1) + 1;

    const numVariants = req.numVariants ?? 1;
    const created: string[] = [];

    // Aggregate reference URLs: explicit ones + character bible refs.
    const combinedRefs = Array.from(
      new Set([
        ...(req.referenceImageUrls || []),
        ...(req.characterRefUrl ? [req.characterRefUrl] : []),
        ...(req.styleRefUrl ? [req.styleRefUrl] : []),
        ...bibleRefUrls,
      ]),
    ).slice(0, 4);

    for (let i = 0; i < numVariants; i++) {
      const aiJob = await this.prisma.aIJob.create({
        data: {
          kind: "STORYBOARD_GENERATE",
          userId,
          projectId: shot.projectId,
          providerId: providerRow.id,
          modelKey: req.modelKey,
          status: GenerationStatus.PENDING,
          inputJson: { prompt, ...req, bibleRefUrls },
        },
      });

      const sb = await this.prisma.storyboard.create({
        data: {
          projectId: shot.projectId,
          shotId: shot.id,
          variantIndex: nextVariant++,
          prompt,
          negativePrompt: req.negativePrompt,
          referenceUrls: combinedRefs,
          providerId: providerRow.id,
          modelKey: req.modelKey || "fal-ai/flux-pro/v1.1",
          aspectRatio: req.aspectRatio,
          width: req.width,
          height: req.height,
          status: GenerationStatus.PENDING,
          jobId: aiJob.id,
        },
      });

      await this.jobs.enqueueSubmitStoryboard({
        storyboardId: sb.id,
        prompt,
        negativePrompt: req.negativePrompt,
        width: req.width,
        height: req.height,
        aspectRatio: req.aspectRatio,
        referenceImageUrls: combinedRefs,
        characterRefUrl: req.characterRefUrl,
        styleRefUrl: req.styleRefUrl,
        refStrength: req.refStrength,
        seed: req.seed,
      });

      created.push(sb.id);
    }
    return this.listForShot(shot.id);
  }

  async select(storyboardId: string) {
    const sb = await this.prisma.storyboard.findUnique({
      where: { id: storyboardId },
    });
    if (!sb) throw new NotFoundException();
    await this.prisma.storyboard.updateMany({
      where: { shotId: sb.shotId },
      data: { isSelected: false },
    });
    return this.prisma.storyboard.update({
      where: { id: storyboardId },
      data: { isSelected: true },
    });
  }
}
