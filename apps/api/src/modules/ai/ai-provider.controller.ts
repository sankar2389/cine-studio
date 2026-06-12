import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AICapability } from "@prisma/client";
import { Public } from "@common/decorators/public.decorator";
import { AIRegistry } from "./ai-registry.service";

@ApiTags("ai-providers")
@Controller("ai/providers")
export class AIProviderController {
  constructor(private readonly registry: AIRegistry) {}

  @Public()
  @Get()
  catalog(@Query("capability") capability?: AICapability) {
    const all = this.registry.catalog();
    if (!capability) return all;
    return all
      .filter((p) => p.capabilities.includes(capability))
      .map((p) => ({
        ...p,
        models: p.models.filter((m) => m.capability === capability),
      }));
  }
}
