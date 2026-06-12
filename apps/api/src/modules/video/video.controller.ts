import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { VideoService } from "./video.service";

@ApiBearerAuth()
@ApiTags("videos")
@Controller("projects/:projectId/videos")
export class VideoController {
  constructor(private readonly svc: VideoService) {}

  @Get()
  list(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Query("shotId") shotId?: string,
  ) {
    if (shotId) return this.svc.listForShot(shotId);
    return this.svc.listForProject(projectId);
  }

  @Post("generate")
  generate(
    @CurrentUser("id") uid: string,
    @Body() body: Parameters<VideoService["generate"]>[1],
  ) {
    return this.svc.generate(uid, body);
  }

  /** Queue ffmpeg stitching of all successful clips for a scene → scene previs MP4. */
  @Post("scene/:sceneId/stitch")
  stitch(@CurrentUser("id") uid: string, @Param("sceneId") sceneId: string) {
    return this.svc.stitchScenePrevis(sceneId, uid);
  }
}
