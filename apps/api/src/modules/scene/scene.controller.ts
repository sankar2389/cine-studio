import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SceneService } from "./scene.service";

@ApiBearerAuth()
@ApiTags("scenes")
@Controller("projects/:projectId/scenes")
export class SceneController {
  constructor(private readonly svc: SceneService) {}

  @Get() list(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.listForProject(projectId);
  }
  @Get(":id") get(@Param("id") id: string) {
    return this.svc.get(id);
  }
  @Patch(":id") update(@Param("id") id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }
}
