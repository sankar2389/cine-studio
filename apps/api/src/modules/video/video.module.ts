import { Module } from "@nestjs/common";
import { VideoService } from "./video.service";
import { StoryboardModule } from "../storyboard/storyboard.module";

@Module({
  imports: [StoryboardModule],
  providers: [VideoService],
  exports: [VideoService],
})
export class VideoModule {}
