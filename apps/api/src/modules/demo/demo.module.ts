import { Module } from "@nestjs/common";
import { ScreenplayModule } from "../screenplay/screenplay.module";
import { DemoService } from "./demo.service";

@Module({
  imports: [ScreenplayModule],
  providers: [DemoService],
  exports: [DemoService],
})
export class DemoModule {}
