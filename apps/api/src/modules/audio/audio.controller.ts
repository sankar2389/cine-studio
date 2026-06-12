import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AudioKind } from "@prisma/client";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { AudioService } from "./audio.service";
import { ElevenLabsProvider } from "../ai/providers/elevenlabs.provider";

@ApiBearerAuth()
@ApiTags("audio")
@Controller("projects/:projectId/audio")
export class AudioController {
  constructor(
    private readonly svc: AudioService,
    private readonly elevenlabs: ElevenLabsProvider,
  ) {}

  @Get()
  list(
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Query("kind") kind?: AudioKind,
  ) {
    return this.svc.list(projectId, kind);
  }

  @Post("generate")
  generate(
    @CurrentUser("id") uid: string,
    @Param("projectId", ResolveProjectIdPipe) projectId: string,
    @Body() body: Parameters<AudioService["generate"]>[2],
  ) {
    return this.svc.generate(uid, projectId, body);
  }

  @Post(":id/select")
  select(@Param("id") id: string) {
    return this.svc.select(id);
  }

  /** ElevenLabs voice catalog — used by the UI to populate the voice picker. */
  @Get("voices/elevenlabs")
  voices() {
    return this.elevenlabs.listVoices();
  }
}
