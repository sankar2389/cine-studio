import { Module } from "@nestjs/common";
import { ShotService } from "./shot.service";
import { ShotCsvImportService } from "./shot-csv-import.service";

@Module({
  providers: [ShotService, ShotCsvImportService],
  exports: [ShotService, ShotCsvImportService],
})
export class ShotModule {}
