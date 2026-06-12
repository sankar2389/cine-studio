import { Controller, Get } from "@nestjs/common";
import { Public } from "@common/decorators/public.decorator";

@Controller()
export class HealthController {
  @Public()
  @Get("health")
  health() {
    return {
      status: "ok",
      service: "cine-studio-api",
      timestamp: new Date().toISOString(),
    };
  }
}
