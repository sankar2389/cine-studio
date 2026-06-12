import { Module } from "@nestjs/common";
import { BreakdownService } from "./breakdown.service";

@Module({
  providers: [BreakdownService],
  exports: [BreakdownService],
})
export class BreakdownModule {}
