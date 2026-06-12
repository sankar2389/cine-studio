import { Module } from "@nestjs/common";
import { CallSheetService } from "./callsheet.service";
import { CallSheetPdfService } from "./callsheet-pdf.service";
import { MediaModule } from "../media/media.module";

@Module({
  imports: [MediaModule],
  providers: [CallSheetService, CallSheetPdfService],
  exports: [CallSheetService, CallSheetPdfService],
})
export class CallSheetModule {}
