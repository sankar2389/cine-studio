import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { Queue } from "bullmq";
import { AI_QUEUE, JOB_KINDS, pollDelayMs } from "./queue.constants";
import {
  PollStoryboardJobData,
  PollVideoJobData,
  StitchScenePrevisJobData,
  SubmitStoryboardJobData,
  SubmitVideoJobData,
} from "./dto";

@Injectable()
export class AIJobService {
  constructor(@InjectQueue(AI_QUEUE) private readonly queue: Queue) {}

  enqueueSubmitStoryboard(data: SubmitStoryboardJobData) {
    return this.queue.add(JOB_KINDS.SUBMIT_STORYBOARD, data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
    });
  }

  enqueuePollStoryboard(storyboardId: string, attempt = 0) {
    const data: PollStoryboardJobData = { storyboardId, attempt };
    return this.queue.add(JOB_KINDS.POLL_STORYBOARD, data, {
      delay: pollDelayMs(attempt),
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
    });
  }

  enqueueSubmitVideo(data: SubmitVideoJobData) {
    return this.queue.add(JOB_KINDS.SUBMIT_VIDEO, data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
    });
  }

  enqueuePollVideo(videoClipId: string, attempt = 0) {
    const data: PollVideoJobData = { videoClipId, attempt };
    return this.queue.add(JOB_KINDS.POLL_VIDEO, data, {
      delay: pollDelayMs(attempt),
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
    });
  }

  enqueueStitchScenePrevis(data: StitchScenePrevisJobData) {
    return this.queue.add(JOB_KINDS.STITCH_SCENE_PREVIS, data, {
      attempts: 2,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 50 },
    });
  }
}
