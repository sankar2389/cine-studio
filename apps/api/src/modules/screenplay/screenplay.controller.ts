import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { ScreenplayService } from "./screenplay.service";
import { CreateScreenplayDto } from "./dto/screenplay.dto";

@ApiBearerAuth()
@ApiTags("screenplays")
@Controller("projects/:projectId/screenplays")
export class ScreenplayController {
  constructor(private readonly svc: ScreenplayService) {}

  @Post()
  create(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Body() dto: CreateScreenplayDto,
  ) {
    return this.svc.create(projectId, {
      title: dto.title,
      format: dto.format ?? "PLAIN_TEXT",
      rawText: dto.rawText,
      sourceUrl: dto.sourceUrl,
    });
  }

  /**
   * Multipart upload — drag-drop a PDF/FDX/Fountain/TXT. Format is auto-detected.
   * Accepts files up to 50 MB (configured at app.module level via ValidationPipe).
   */
  @Post("import")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 50 * 1024 * 1024 } }),
  )
  import(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @UploadedFile() file: any,
    @Body("title") title?: string,
  ) {
    if (!file) throw new Error("No file uploaded");
    return this.svc.importFromFile(projectId, file, title);
  }

  @Get()
  list(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.listForProject(projectId);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.svc.getById(id);
  }

  /**
   * Update screenplay rawText + title from the WYSIWYG editor.
   * If `reparse` is true (default), scenes are re-derived from the new text.
   */
  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() body: { rawText?: string; title?: string; reparse?: boolean },
  ) {
    return this.svc.updateContent(id, body);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }
}
