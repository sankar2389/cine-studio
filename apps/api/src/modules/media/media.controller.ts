import {
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
  Body,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { MediaKind } from "@prisma/client";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { MediaService } from "./media.service";

@ApiBearerAuth()
@ApiTags("media")
@Controller("media")
export class MediaController {
  constructor(private readonly svc: MediaService) {}

  @Get()
  list(
    @Query("projectId") projectId?: string,
    @Query("kind") kind?: MediaKind,
  ) {
    return this.svc.list(projectId, kind);
  }

  @Post("upload")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file"))
  async upload(
    @CurrentUser("id") uid: string,
    @UploadedFile() file: any,
    @Body("projectId") projectId?: string,
    @Body("kind") kind?: MediaKind,
  ) {
    return this.svc.upload({
      uploaderId: uid,
      projectId,
      kind,
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });
  }
}
