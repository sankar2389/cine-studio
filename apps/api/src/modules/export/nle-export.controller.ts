import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { NleExportFormat } from "@prisma/client";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { NleExportService } from "./nle-export.service";

@ApiBearerAuth()
@ApiTags("export")
@Controller("projects/:projectId/exports")
export class NleExportController {
  constructor(private readonly svc: NleExportService) {}

  @Get()
  list(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.list(projectId);
  }

  @Post()
  create(
    @CurrentUser("id") uid: string,
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Body() body: { format: NleExportFormat },
  ) {
    return this.svc.export(projectId, body.format, uid);
  }
}
