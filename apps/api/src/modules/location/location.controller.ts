import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { LocationService } from "./location.service";

@ApiBearerAuth()
@ApiTags("locations")
@Controller("projects/:projectId/locations")
export class LocationController {
  constructor(private readonly svc: LocationService) {}
  @Get() list(@Param("projectId", ResolveProjectIdPipe) pid: string) {
    return this.svc.list(pid);
  }
  @Post() create(
    @Param("projectId", ResolveProjectIdPipe) pid: string,
    @Body() body: any,
  ) {
    return this.svc.create(pid, body);
  }
  @Patch(":id") update(@Param("id") id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }
  @Delete(":id") remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }
}
