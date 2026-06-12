import { Module } from "@nestjs/common";
import { ScreenplayService } from "./screenplay.service";

@Module({
  providers: [ScreenplayService],
  exports: [ScreenplayService],
})
export class ScreenplayModule {}
