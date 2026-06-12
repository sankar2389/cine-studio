import { Module } from "@nestjs/common";
import { NleExportService } from "./nle-export.service";
import { MediaModule } from "../media/media.module";

@Module({
  imports: [MediaModule],
  providers: [NleExportService],
  exports: [NleExportService],
})
export class NleExportModule {}
