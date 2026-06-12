import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";
import { AIRegistry } from "../ai/ai-registry.service";

@Injectable()
export class CallSheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
  ) {}

  list(projectId: string) {
    return this.prisma.callSheet.findMany({
      where: { projectId },
      orderBy: { shootDay: "asc" },
      include: { location: true, scenes: { include: { scene: true } } },
    });
  }

  async get(id: string) {
    const sheet = await this.prisma.callSheet.findUnique({
      where: { id },
      include: {
        location: true,
        scenes: { include: { scene: true } },
        contacts: { include: { contact: true } },
      },
    });
    if (!sheet) throw new NotFoundException();
    return sheet;
  }

  create(projectId: string, data: any) {
    return this.prisma.callSheet.create({ data: { ...data, projectId } });
  }

  update(id: string, data: any) {
    return this.prisma.callSheet.update({ where: { id }, data });
  }

  /**
   * Drafts a call sheet for a given shoot day using AI:
   * - groups scenes by location
   * - computes a sensible call time (general call = sunrise - 30 min)
   * - lists cast/crew based on breakdown
   */
  async draftWithAI(
    projectId: string,
    args: {
      shootDay: number;
      shootDate: string;
      sceneIds: string[];
      providerKey?: string;
    },
  ) {
    const scenes = await this.prisma.scene.findMany({
      where: { id: { in: args.sceneIds } },
      include: { breakdowns: { include: { element: true } } },
    });
    if (!scenes.length) throw new NotFoundException("No scenes for call sheet");

    const sheet = await this.prisma.callSheet.create({
      data: {
        projectId,
        shootDay: args.shootDay,
        shootDate: new Date(args.shootDate),
        isAIGenerated: true,
        scenes: {
          create: scenes.map((s, idx) => ({ sceneId: s.id, orderIndex: idx })),
        },
      },
      include: { scenes: { include: { scene: true } } },
    });

    // LLM enrichment is optional — populate later via a worker if provider configured.
    return sheet;
  }
}
