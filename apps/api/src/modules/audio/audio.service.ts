import { Injectable, NotFoundException } from "@nestjs/common";
import { AICapability, AudioKind, GenerationStatus } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";
import { MediaService } from "../media/media.service";
import { CostEstimateService } from "../ai/cost-estimate.service";
import { lookupCost } from "../ai/cost-catalog";

export interface GenerateAudioRequest {
  kind: AudioKind;
  text?: string;
  prompt?: string;
  providerKey: string;
  modelKey?: string;
  voiceId?: string;
  sceneId?: string;
  shotId?: string;
  characterId?: string;
  durationSec?: number;
  options?: Record<string, unknown>;
}

/**
 * AudioService — generates voiceover / dialogue / music / SFX / ambient.
 *
 * Sync providers (ElevenLabs) return audio inline as a `data:audio/mpeg;base64,…`
 * URL — we materialize it into MinIO before persisting. Async providers
 * (Suno / Mubert when wired) will be hooked through BullMQ like the video pipeline.
 */
@Injectable()
export class AudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
    private readonly media: MediaService,
    private readonly costSvc: CostEstimateService,
  ) {}

  list(projectId: string, kind?: AudioKind) {
    return this.prisma.audioClip.findMany({
      where: { projectId, ...(kind ? { kind } : {}) },
      orderBy: [{ kind: "asc" }, { createdAt: "desc" }],
      include: { character: { select: { id: true, name: true } } },
    });
  }

  async generate(userId: string, projectId: string, req: GenerateAudioRequest) {
    const provider = this.ai.get(req.providerKey);
    if (!provider.generateAudio)
      throw new Error(`${req.providerKey} cannot generate audio`);
    const audioCaps: AICapability[] = [
      AICapability.AUDIO,
      AICapability.TTS,
      AICapability.MUSIC,
      AICapability.SFX,
    ];
    if (!provider.capabilities.some((c) => audioCaps.includes(c))) {
      throw new Error(`${req.providerKey} has no audio capability`);
    }

    // Character → voiceId default
    let voiceId = req.voiceId;
    if (req.characterId && !voiceId) {
      const c = await this.prisma.character.findUnique({
        where: { id: req.characterId },
        select: { voiceId: true, voiceModelKey: true },
      });
      if (c?.voiceId) voiceId = c.voiceId;
    }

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

    const last = await this.prisma.audioClip.findFirst({
      where: {
        projectId,
        sceneId: req.sceneId ?? null,
        shotId: req.shotId ?? null,
        characterId: req.characterId ?? null,
        kind: req.kind,
      },
      orderBy: { variantIndex: "desc" },
      select: { variantIndex: true },
    });
    const variantIndex = (last?.variantIndex ?? -1) + 1;

    const aiJob = await this.prisma.aIJob.create({
      data: {
        kind: "AUDIO_GENERATE",
        userId,
        projectId,
        providerId: providerRow.id,
        modelKey: req.modelKey,
        status: GenerationStatus.PENDING,
        inputJson: { ...req } as any,
      },
    });

    const clip = await this.prisma.audioClip.create({
      data: {
        projectId,
        sceneId: req.sceneId,
        shotId: req.shotId,
        characterId: req.characterId,
        kind: req.kind,
        text: req.text,
        prompt: req.prompt,
        voiceId,
        variantIndex,
        providerId: providerRow.id,
        modelKey: req.modelKey ?? "eleven_multilingual_v2",
        status: GenerationStatus.PENDING,
        jobId: aiJob.id,
      },
    });

    try {
      const submit = await provider.generateAudio({
        modelKey: req.modelKey,
        text: req.text,
        prompt: req.prompt,
        voiceId,
        durationSec: req.durationSec,
        options: req.options,
      });

      // Sync providers return inline data: URLs — materialize to MinIO.
      let url = submit.outputUrls?.[0];
      if (url?.startsWith("data:")) {
        const m = url.match(/^data:([^;]+);base64,(.+)$/);
        if (m) {
          const mime = m[1];
          const buf = Buffer.from(m[2], "base64");
          const asset = await this.media.upload({
            uploaderId: userId,
            projectId,
            kind: "AUDIO" as any,
            filename: `${req.kind.toLowerCase()}-${clip.id}.mp3`,
            mimeType: mime,
            buffer: buf,
          });
          url = asset.url;
        }
      }

      // Cost estimate from catalog
      const cost = lookupCost(provider.key, req.modelKey);
      const costUsd =
        cost?.per1kInputUsd && req.text
          ? cost.per1kInputUsd * (req.text.length / 1000)
          : (cost?.perCallUsd ?? null);

      const final = url
        ? { status: GenerationStatus.SUCCEEDED, audioUrl: url, costUsd }
        : { status: GenerationStatus.RUNNING, costUsd };

      await this.prisma.audioClip.update({
        where: { id: clip.id },
        data: final,
      });
      await this.prisma.aIJob.update({
        where: { id: aiJob.id },
        data: {
          externalJobId: submit.externalJobId,
          status:
            submit.status === "SUCCEEDED"
              ? GenerationStatus.SUCCEEDED
              : GenerationStatus.RUNNING,
          startedAt: new Date(),
          completedAt: submit.status === "SUCCEEDED" ? new Date() : null,
          costUsd,
        },
      });
    } catch (e: any) {
      await this.prisma.audioClip.update({
        where: { id: clip.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: e?.message?.slice(0, 500),
        },
      });
      await this.prisma.aIJob.update({
        where: { id: aiJob.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: e?.message?.slice(0, 500),
        },
      });
    }

    return this.prisma.audioClip.findUnique({
      where: { id: clip.id },
      include: { character: { select: { id: true, name: true } } },
    });
  }

  async select(id: string) {
    const clip = await this.prisma.audioClip.findUnique({ where: { id } });
    if (!clip) throw new NotFoundException();
    await this.prisma.audioClip.updateMany({
      where: {
        projectId: clip.projectId,
        kind: clip.kind,
        sceneId: clip.sceneId ?? null,
        shotId: clip.shotId ?? null,
        characterId: clip.characterId ?? null,
      },
      data: { isSelected: false },
    });
    return this.prisma.audioClip.update({
      where: { id },
      data: { isSelected: true },
    });
  }
}
