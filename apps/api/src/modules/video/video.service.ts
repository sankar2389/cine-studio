import { Injectable, NotFoundException } from "@nestjs/common";
import { GenerationStatus, VideoClipSource } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";
import { PromptBuilderService } from "../storyboard/prompt-builder.service";
import { AIJobService } from "../ai-worker/ai-job.service";

interface GenerateVideoRequest {
  shotId: string;
  storyboardId?: string;
  providerKey?: string;
  modelKey?: string;
  startImageUrl?: string;
  endImageUrl?: string;
  motionPrompt?: string;
  cameraMovement?: string;
  durationSec?: number;
  fps?: number;
  aspectRatio?: string;
  width?: number;
  height?: number;
  referenceImageUrls?: string[];
  seed?: number;
}

@Injectable()
export class VideoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
    private readonly prompts: PromptBuilderService,
    private readonly jobs: AIJobService,
  ) {}

  listForShot(shotId: string) {
    return this.prisma.videoClip.findMany({
      where: { shotId },
      orderBy: { createdAt: "desc" },
      include: { job: { select: { id: true, status: true } } },
    });
  }

  listForProject(projectId: string) {
    return this.prisma.videoClip.findMany({
      where: { projectId },
      orderBy: [
        { shot: { scene: { orderIndex: "asc" } } },
        { shot: { orderIndex: "asc" } },
      ],
      include: {
        shot: { include: { scene: true } },
        storyboard: true,
        job: { select: { id: true, status: true } },
      },
    });
  }

  async generate(userId: string, req: GenerateVideoRequest) {
    const shot = await this.prisma.shot.findUnique({
      where: { id: req.shotId },
      include: {
        scene: true,
        project: true,
        storyboards: { where: { isSelected: true } },
      },
    });
    if (!shot) throw new NotFoundException("Shot not found");

    let startImageUrl = req.startImageUrl;
    let storyboardId = req.storyboardId;
    if (!startImageUrl && storyboardId) {
      const sb = await this.prisma.storyboard.findUnique({
        where: { id: storyboardId },
      });
      startImageUrl = sb?.imageUrl ?? undefined;
    }
    if (!startImageUrl && shot.storyboards[0]?.imageUrl) {
      startImageUrl = shot.storyboards[0].imageUrl;
      storyboardId = shot.storyboards[0].id;
    }

    const motion =
      req.motionPrompt ??
      (await this.prompts.buildVideoMotionPrompt({
        sceneHeading: shot.scene.heading,
        sceneContent: shot.scene.content,
        shotType: shot.type,
        shotAngle: shot.angle,
        shotMovement: shot.movement,
        shotDescription: shot.description,
        shotAction: shot.action ?? undefined,
        characters: [],
      }));

    const providerKey = req.providerKey || "fal";
    const provider = this.ai.get(providerKey);
    if (!provider.generateVideo)
      throw new Error(`${providerKey} cannot generate video`);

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

    const aiJob = await this.prisma.aIJob.create({
      data: {
        kind: "VIDEO_GENERATE",
        userId,
        projectId: shot.projectId,
        providerId: providerRow.id,
        modelKey: req.modelKey,
        status: GenerationStatus.PENDING,
        inputJson: { ...req, motionPrompt: motion, startImageUrl },
      },
    });

    const clip = await this.prisma.videoClip.create({
      data: {
        projectId: shot.projectId,
        shotId: shot.id,
        storyboardId,
        source: startImageUrl
          ? VideoClipSource.IMAGE_TO_VIDEO
          : VideoClipSource.TEXT_TO_VIDEO,
        prompt: shot.description,
        motionPrompt: motion,
        startImageUrl,
        endImageUrl: req.endImageUrl,
        referenceUrls: req.referenceImageUrls || [],
        providerId: providerRow.id,
        modelKey: req.modelKey || "fal-ai/kling-video/v2/master/image-to-video",
        durationSec: req.durationSec,
        width: req.width,
        height: req.height,
        fps: req.fps,
        status: GenerationStatus.PENDING,
        jobId: aiJob.id,
      },
    });

    await this.jobs.enqueueSubmitVideo({
      videoClipId: clip.id,
      prompt: shot.description,
      motionPrompt: motion,
      startImageUrl,
      endImageUrl: req.endImageUrl,
      referenceImageUrls: req.referenceImageUrls,
      durationSec: req.durationSec,
      fps: req.fps,
      aspectRatio: req.aspectRatio,
      width: req.width,
      height: req.height,
      cameraMovement: req.cameraMovement,
      seed: req.seed,
    });

    return this.prisma.videoClip.findUnique({ where: { id: clip.id } });
  }

  /** Queue an ffmpeg job to stitch all SUCCEEDED clips for a scene into a single previs MP4. */
  stitchScenePrevis(sceneId: string, userId: string) {
    return this.jobs.enqueueStitchScenePrevis({ sceneId, userId });
  }
}
