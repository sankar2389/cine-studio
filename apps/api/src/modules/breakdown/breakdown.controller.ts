import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { BreakdownService } from "./breakdown.service";

@ApiBearerAuth()
@ApiTags("breakdown")
@Controller("projects/:projectId/breakdown")
export class BreakdownController {
  constructor(private readonly svc: BreakdownService) {}

  @Get()
  get(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.getForProject(projectId);
  }

  @Post("extract")
  extract(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Body() body: { providerKey?: string; modelKey?: string } = {},
  ) {
    return this.svc.extractForProject(projectId, body);
  }
}
