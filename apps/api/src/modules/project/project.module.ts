import { Module } from "@nestjs/common";
import { ProjectService } from "./project.service";
import { ProjectStateService } from "./project-state.service";

@Module({
  providers: [ProjectService, ProjectStateService],
  exports: [ProjectService, ProjectStateService],
})
export class ProjectModule {}
