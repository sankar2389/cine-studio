import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { GenerationStatus } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../../ai/ai-registry.service";
import { AIJobService } from "../ai-job.service";
import { AI_QUEUE, JOB_KINDS, MAX_POLL_ATTEMPTS } from "../queue.constants";
import { PollVideoJobData, SubmitVideoJobData } from "../dto";

@Injectable()
@Processor(AI_QUEUE, { concurrency: 2 })
export class VideoProcessor extends WorkerHost {
  private readonly logger = new Logger(VideoProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
    private readonly jobs: AIJobService,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case JOB_KINDS.SUBMIT_VIDEO:
        return this.handleSubmit(job as Job<SubmitVideoJobData>);
      case JOB_KINDS.POLL_VIDEO:
        return this.handlePoll(job as Job<PollVideoJobData>);
      default:
        return;
    }
  }

  private async handleSubmit(job: Job<SubmitVideoJobData>) {
    const { videoClipId } = job.data;
    const clip = await this.prisma.videoClip.findUnique({
      where: { id: videoClipId },
      include: { provider: true, job: true },
    });
    if (!clip) return;

    const provider = this.ai.get(clip.provider.key);
    if (!provider.generateVideo)
      throw new Error(`${provider.key} cannot generate video`);

    await this.prisma.videoClip.update({
      where: { id: clip.id },
      data: { status: GenerationStatus.RUNNING },
    });
    if (clip.job) {
      await this.prisma.aIJob.update({
        where: { id: clip.job.id },
        data: { status: GenerationStatus.RUNNING, startedAt: new Date() },
      });
    }

    const submit = await provider.generateVideo({
      modelKey: clip.modelKey,
      prompt: job.data.prompt ?? clip.prompt ?? undefined,
      motionPrompt: job.data.motionPrompt ?? clip.motionPrompt ?? undefined,
      startImageUrl: job.data.startImageUrl ?? clip.startImageUrl ?? undefined,
      endImageUrl: job.data.endImageUrl ?? clip.endImageUrl ?? undefined,
      referenceImageUrls: job.data.referenceImageUrls ?? clip.referenceUrls,
      durationSec: job.data.durationSec ?? clip.durationSec ?? undefined,
      fps: job.data.fps ?? clip.fps ?? undefined,
      aspectRatio: job.data.aspectRatio,
      width: job.data.width ?? clip.width ?? undefined,
      height: job.data.height ?? clip.height ?? undefined,
      cameraMovement: job.data.cameraMovement,
      seed: job.data.seed,
    });

    if (clip.job) {
      await this.prisma.aIJob.update({
        where: { id: clip.job.id },
        data: {
          externalJobId: submit.externalJobId,
          status: submit.status as GenerationStatus,
        },
      });
    }

    if (submit.status === "SUCCEEDED" && submit.outputUrls?.[0]) {
      await this.prisma.videoClip.update({
        where: { id: clip.id },
        data: {
          status: GenerationStatus.SUCCEEDED,
          videoUrl: submit.outputUrls[0],
        },
      });
      if (clip.job) {
        await this.prisma.aIJob.update({
          where: { id: clip.job.id },
          data: { status: GenerationStatus.SUCCEEDED, completedAt: new Date() },
        });
      }
      return;
    }

    await this.jobs.enqueuePollVideo(clip.id, 0);
  }

  private async handlePoll(job: Job<PollVideoJobData>) {
    const { videoClipId, attempt } = job.data;
    const clip = await this.prisma.videoClip.findUnique({
      where: { id: videoClipId },
      include: { provider: true, job: true },
    });
    if (!clip || !clip.job?.externalJobId) return;
    if (
      clip.status === GenerationStatus.SUCCEEDED ||
      clip.status === GenerationStatus.FAILED
    )
      return;

    if (attempt >= MAX_POLL_ATTEMPTS) {
      const msg = `Polling timed out after ${attempt} attempts`;
      await this.prisma.videoClip.update({
        where: { id: clip.id },
        data: { status: GenerationStatus.FAILED, errorMessage: msg },
      });
      await this.prisma.aIJob.update({
        where: { id: clip.job.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: msg,
          completedAt: new Date(),
        },
      });
      return;
    }

    const provider = this.ai.get(clip.provider.key);
    if (!provider.pollJob) return;

    let poll;
    try {
      poll = await provider.pollJob(clip.job.externalJobId);
    } catch (e: any) {
      this.logger.warn(`Poll error for clip ${clip.id}: ${e.message}`);
      await this.jobs.enqueuePollVideo(clip.id, attempt + 1);
      return;
    }

    if (poll.status === "SUCCEEDED" && poll.outputUrls?.[0]) {
      await this.prisma.videoClip.update({
        where: { id: clip.id },
        data: {
          status: GenerationStatus.SUCCEEDED,
          videoUrl: poll.outputUrls[0],
          durationSec: poll.durationSec ?? clip.durationSec,
          width: poll.width ?? clip.width,
          height: poll.height ?? clip.height,
        },
      });
      await this.prisma.aIJob.update({
        where: { id: clip.job.id },
        data: { status: GenerationStatus.SUCCEEDED, completedAt: new Date() },
      });
      return;
    }

    if (poll.status === "FAILED") {
      await this.prisma.videoClip.update({
        where: { id: clip.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: poll.errorMessage,
        },
      });
      await this.prisma.aIJob.update({
        where: { id: clip.job.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: poll.errorMessage,
          completedAt: new Date(),
        },
      });
      return;
    }

    await this.jobs.enqueuePollVideo(clip.id, attempt + 1);
  }
}
