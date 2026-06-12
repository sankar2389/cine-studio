import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Patch, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CharacterService } from "./character.service";
import { CharacterBibleService } from "./character-bible.service";

@ApiBearerAuth()
@ApiTags("characters")
@Controller("projects/:projectId/characters")
export class CharacterController {
  constructor(
    private readonly svc: CharacterService,
    private readonly bible: CharacterBibleService,
  ) {}

  @Get() list(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.listForProject(projectId);
  }
  @Get(":id") get(@Param("id") id: string) {
    return this.svc.get(id);
  }
  @Patch(":id") update(@Param("id") id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }

  /** PUT the whole CharacterBible JSON. Pass null to clear. */
  @Put(":id/bible")
  async updateBible(@Param("id") id: string, @Body() body: any) {
    return this.svc.updateBible(id, body?.bible ?? body);
  }

  /** Preview the prompt fragment that will be injected into image gen. */
  @Get(":id/bible/preview")
  async previewBible(@Param("id") id: string) {
    const c = await this.svc.get(id);
    if (!c) return { error: "not found" };
    return {
      promptFragment: this.bible.promptFragment(c),
      referenceUrls: this.bible.referenceUrls(c),
      bible: this.bible.bible(c),
    };
  }
}
