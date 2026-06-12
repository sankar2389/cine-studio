import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { GenerationStatus } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../../ai/ai-registry.service";
import { AI_QUEUE, JOB_KINDS, MAX_POLL_ATTEMPTS } from "../queue.constants";
import { AIJobService } from "../ai-job.service";
import { PollStoryboardJobData, SubmitStoryboardJobData } from "../dto";

@Injectable()
@Processor(AI_QUEUE, { concurrency: 4 })
export class StoryboardProcessor extends WorkerHost {
  private readonly logger = new Logger(StoryboardProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
    private readonly jobs: AIJobService,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case JOB_KINDS.SUBMIT_STORYBOARD:
        return this.handleSubmit(job as Job<SubmitStoryboardJobData>);
      case JOB_KINDS.POLL_STORYBOARD:
        return this.handlePoll(job as Job<PollStoryboardJobData>);
      default:
        return;
    }
  }

  private async handleSubmit(job: Job<SubmitStoryboardJobData>) {
    const { storyboardId } = job.data;
    const sb = await this.prisma.storyboard.findUnique({
      where: { id: storyboardId },
      include: { provider: true, job: true },
    });
    if (!sb) {
      this.logger.warn(`Storyboard ${storyboardId} not found — skipping`);
      return;
    }

    const provider = this.ai.get(sb.provider.key);
    if (!provider.generateImage)
      throw new Error(`${provider.key} cannot generate images`);

    await this.prisma.storyboard.update({
      where: { id: sb.id },
      data: { status: GenerationStatus.RUNNING },
    });
    if (sb.job) {
      await this.prisma.aIJob.update({
        where: { id: sb.job.id },
        data: { status: GenerationStatus.RUNNING, startedAt: new Date() },
      });
    }

    const submit = await provider.generateImage({
      modelKey: sb.modelKey,
      prompt: sb.prompt,
      negativePrompt: sb.negativePrompt ?? undefined,
      width: sb.width ?? undefined,
      height: sb.height ?? undefined,
      aspectRatio: sb.aspectRatio ?? undefined,
      numImages: 1,
      referenceImageUrls: job.data.referenceImageUrls,
      characterRefUrl: job.data.characterRefUrl,
      styleRefUrl: job.data.styleRefUrl,
      refStrength: job.data.refStrength,
      seed: job.data.seed,
    });

    if (sb.job) {
      await this.prisma.aIJob.update({
        where: { id: sb.job.id },
        data: {
          externalJobId: submit.externalJobId,
          status: submit.status as GenerationStatus,
        },
      });
    }

    if (submit.status === "SUCCEEDED" && submit.outputUrls?.[0]) {
      await this.prisma.storyboard.update({
        where: { id: sb.id },
        data: {
          status: GenerationStatus.SUCCEEDED,
          imageUrl: submit.outputUrls[0],
        },
      });
      if (sb.job) {
        await this.prisma.aIJob.update({
          where: { id: sb.job.id },
          data: {
            status: GenerationStatus.SUCCEEDED,
            completedAt: new Date(),
            outputJson: { urls: submit.outputUrls },
          },
        });
      }
      return;
    }

    // Async — enqueue polling.
    await this.jobs.enqueuePollStoryboard(sb.id, 0);
  }

  private async handlePoll(job: Job<PollStoryboardJobData>) {
    const { storyboardId, attempt } = job.data;
    const sb = await this.prisma.storyboard.findUnique({
      where: { id: storyboardId },
      include: { provider: true, job: true },
    });
    if (!sb || !sb.job?.externalJobId) return;
    if (
      sb.status === GenerationStatus.SUCCEEDED ||
      sb.status === GenerationStatus.FAILED
    )
      return;

    if (attempt >= MAX_POLL_ATTEMPTS) {
      const msg = `Polling timed out after ${attempt} attempts`;
      await this.prisma.storyboard.update({
        where: { id: sb.id },
        data: { status: GenerationStatus.FAILED, errorMessage: msg },
      });
      await this.prisma.aIJob.update({
        where: { id: sb.job.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: msg,
          completedAt: new Date(),
        },
      });
      return;
    }

    const provider = this.ai.get(sb.provider.key);
    if (!provider.pollJob) return;

    let poll;
    try {
      poll = await provider.pollJob(sb.job.externalJobId);
    } catch (e: any) {
      this.logger.warn(`Poll error for ${sb.id}: ${e.message}`);
      await this.jobs.enqueuePollStoryboard(sb.id, attempt + 1);
      return;
    }

    if (poll.status === "SUCCEEDED" && poll.outputUrls?.[0]) {
      await this.prisma.storyboard.update({
        where: { id: sb.id },
        data: {
          status: GenerationStatus.SUCCEEDED,
          imageUrl: poll.outputUrls[0],
          width: poll.width ?? sb.width,
          height: poll.height ?? sb.height,
        },
      });
      await this.prisma.aIJob.update({
        where: { id: sb.job.id },
        data: {
          status: GenerationStatus.SUCCEEDED,
          completedAt: new Date(),
          outputJson: { urls: poll.outputUrls },
        },
      });
      return;
    }

    if (poll.status === "FAILED") {
      await this.prisma.storyboard.update({
        where: { id: sb.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: poll.errorMessage,
        },
      });
      await this.prisma.aIJob.update({
        where: { id: sb.job.id },
        data: {
          status: GenerationStatus.FAILED,
          errorMessage: poll.errorMessage,
          completedAt: new Date(),
        },
      });
      return;
    }

    await this.jobs.enqueuePollStoryboard(sb.id, attempt + 1);
  }
}
