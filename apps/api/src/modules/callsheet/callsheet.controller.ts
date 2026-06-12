import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { CallSheetService } from "./callsheet.service";
import { CallSheetPdfService } from "./callsheet-pdf.service";

@ApiBearerAuth()
@ApiTags("callsheets")
@Controller("projects/:projectId/callsheets")
export class CallSheetController {
  constructor(
    private readonly svc: CallSheetService,
    private readonly pdf: CallSheetPdfService,
  ) {}

  @Get() list(@Param("projectId", ResolveProjectIdPipe) pid: string) {
    return this.svc.list(pid);
  }
  @Get(":id") get(@Param("id") id: string) {
    return this.svc.get(id);
  }
  @Post() create(
    @Param("projectId", ResolveProjectIdPipe) pid: string,
    @Body() body: any,
  ) {
    return this.svc.create(pid, body);
  }
  @Post("draft") draft(
    @Param("projectId", ResolveProjectIdPipe) pid: string,
    @Body() body: any,
  ) {
    return this.svc.draftWithAI(pid, body);
  }
  @Patch(":id") update(@Param("id") id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }
  @Post(":id/pdf") exportPdf(
    @Param("id") id: string,
    @CurrentUser("id") uid: string,
  ) {
    return this.pdf.render(id, uid);
  }
}
