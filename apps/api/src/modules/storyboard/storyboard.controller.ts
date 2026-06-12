import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { StoryboardService } from "./storyboard.service";

@ApiBearerAuth()
@ApiTags("storyboards")
@Controller("projects/:projectId/storyboards")
export class StoryboardController {
  constructor(private readonly svc: StoryboardService) {}

  @Get()
  list(
    @Param("projectId", ResolveProjectIdPipe) _pid: string,
    @Query("shotId") shotId: string,
  ) {
    return this.svc.listForShot(shotId);
  }

  /** Layered prompt preview — see what the compiler will send before spending. */
  @Get("preview")
  preview(
    @Param("projectId", ResolveProjectIdPipe) _pid: string,
    @Query("shotId") shotId: string,
  ) {
    return this.svc.previewPrompt(shotId);
  }

  @Post("generate")
  generate(
    @CurrentUser("id") uid: string,
    @Body() body: Parameters<StoryboardService["generate"]>[1],
  ) {
    return this.svc.generate(uid, body);
  }

  @Post(":id/select")
  select(@Param("id") id: string) {
    return this.svc.select(id);
  }
}
