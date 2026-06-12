import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class SceneService {
  constructor(private readonly prisma: PrismaService) {}

  listForProject(projectId: string) {
    return this.prisma.scene.findMany({
      where: { projectId },
      orderBy: { orderIndex: "asc" },
      include: { _count: { select: { shots: true, breakdowns: true } } },
    });
  }

  async get(id: string) {
    const scene = await this.prisma.scene.findUnique({
      where: { id },
      include: {
        shots: {
          orderBy: { orderIndex: "asc" },
          include: { storyboards: true, videoClips: true },
        },
        breakdowns: { include: { element: true } },
      },
    });
    if (!scene) throw new NotFoundException("Scene not found");
    return scene;
  }

  update(
    id: string,
    data: {
      content?: string;
      summary?: string;
      notes?: string;
      scriptColor?: string;
    },
  ) {
    return this.prisma.scene.update({ where: { id }, data });
  }
}
