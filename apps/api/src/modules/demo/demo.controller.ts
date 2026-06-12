import { Controller, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "@common/decorators/current-user.decorator";
import { DemoService } from "./demo.service";

@ApiBearerAuth()
@ApiTags("demos")
@Controller("demos")
export class DemoController {
  constructor(private readonly svc: DemoService) {}

  /** Create the canonical INTERSTELLAR sample project (idempotent). */
  @Post("interstellar/load")
  loadInterstellar(@CurrentUser("id") uid: string) {
    return this.svc.loadInterstellar(uid);
  }
}
