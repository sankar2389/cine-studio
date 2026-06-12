import { ResolveProjectIdPipe } from "@common/pipes/resolve-project-id.pipe";
import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CostEstimateService } from "./cost-estimate.service";

@ApiBearerAuth()
@ApiTags("ai-cost")
@Controller()
export class CostController {
  constructor(private readonly svc: CostEstimateService) {}

  @Post("ai/cost/estimate")
  estimate(@Body() body: Parameters<CostEstimateService["estimate"]>[0]) {
    return this.svc.estimate(body);
  }

  @Get("ai/cost/catalog")
  catalog() {
    return this.svc.catalog();
  }

  @Get("projects/:projectId/cost/usage")
  usage(@Param("projectId", ResolveProjectIdPipe) projectId: string) {
    return this.svc.usageForProject(projectId);
  }
}
