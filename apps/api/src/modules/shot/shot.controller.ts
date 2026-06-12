import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { ShotService } from "./shot.service";
import { ShotCsvImportService } from "./shot-csv-import.service";

@ApiBearerAuth()
@ApiTags("shots")
@Controller("projects/:projectId/shots")
export class ShotController {
  constructor(
    private readonly svc: ShotService,
    private readonly csv: ShotCsvImportService,
  ) {}

  @Get()
  list(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Query("sceneId") sceneId?: string,
  ) {
    if (sceneId) return this.svc.listForScene(sceneId);
    return this.svc.listForProject(projectId);
  }

  @Post("scene/:sceneId/generate")
  generate(
    @Param("sceneId") sceneId: string,
    @Body()
    body: {
      providerKey?: string;
      modelKey?: string;
      targetShots?: number;
    } = {},
  ) {
    return this.svc.generateForScene(sceneId, body);
  }

  /** Import a shot list CSV (StudioBinder export, spreadsheet template). */
  @Post("import")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  async import(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @UploadedFile() file: any,
  ) {
    if (!file) throw new Error("No file uploaded");
    const csv = file.buffer.toString("utf-8");
    return this.csv.importForProject(projectId, csv);
  }
}
