import { Module } from "@nestjs/common";
import { AudioService } from "./audio.service";
import { MediaModule } from "../media/media.module";

@Module({
  imports: [MediaModule],
  providers: [AudioService],
  exports: [AudioService],
})
export class AudioModule {}
