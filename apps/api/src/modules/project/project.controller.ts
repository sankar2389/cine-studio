import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { ProjectService } from "./project.service";
import { ProjectStateService } from "./project-state.service";
import { CreateProjectDto, UpdateProjectDto } from "./dto/project.dto";

@ApiBearerAuth()
@ApiTags("projects")
@Controller("projects")
export class ProjectController {
  constructor(
    private readonly svc: ProjectService,
    private readonly state: ProjectStateService,
  ) {}

  @Post() create(
    @CurrentUser("id") uid: string,
    @Body() dto: CreateProjectDto,
  ) {
    return this.svc.create(uid, dto);
  }
  @Get() list(@CurrentUser("id") uid: string) {
    return this.svc.list(uid);
  }

  /** Sweep orphan tasks/contacts/media left over from old project deletes. */
  @Post("cleanup-orphans")
  cleanupOrphans() {
    return this.svc.cleanupOrphans();
  }

  @Get(":id") get(@CurrentUser("id") uid: string, @Param("id") id: string) {
    return this.svc.getById(uid, id);
  }
  @Patch(":id") update(
    @CurrentUser("id") uid: string,
    @Param("id") id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.svc.update(uid, id, dto);
  }
  @Delete(":id") remove(
    @CurrentUser("id") uid: string,
    @Param("id") id: string,
  ) {
    return this.svc.remove(uid, id);
  }

  /** Derived workflow state — phase, gates, "next action" link. */
  @Get(":id/state")
  async getState(@CurrentUser("id") uid: string, @Param("id") id: string) {
    const project = await this.svc.getById(uid, id);
    return this.state.snapshot(project.id, project.slug);
  }
}
