import { Global, Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AI_QUEUE } from "./queue.constants";
import { AIJobService } from "./ai-job.service";
import { AIJobController } from "./ai-job.controller";
import { StoryboardProcessor } from "./processors/storyboard.processor";
import { VideoProcessor } from "./processors/video.processor";
import { StitchProcessor } from "./processors/stitch.processor";
import { MediaModule } from "../media/media.module";

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: AI_QUEUE }), MediaModule],
  controllers: [AIJobController],
  providers: [
    AIJobService,
    StoryboardProcessor,
    VideoProcessor,
    StitchProcessor,
  ],
  exports: [AIJobService, BullModule],
})
export class AIWorkerModule {}
