import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { TaskService } from "./task.service";

@ApiBearerAuth()
@ApiTags("tasks")
@Controller("tasks")
export class TaskController {
  constructor(private readonly svc: TaskService) {}
  @Get() list(
    @CurrentUser("id") uid: string,
    @Query("projectId") projectId?: string,
  ) {
    return this.svc.list(uid, projectId);
  }
  @Post() create(@Body() body: any) {
    return this.svc.create(body);
  }
  @Patch(":id") update(@Param("id") id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }
  @Delete(":id") remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }
}
