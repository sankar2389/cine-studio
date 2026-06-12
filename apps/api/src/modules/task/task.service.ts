import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class TaskService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string, projectId?: string) {
    return this.prisma.task.findMany({
      where: { OR: [{ assigneeId: userId }, projectId ? { projectId } : {}] },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    });
  }
  create(data: any) {
    return this.prisma.task.create({ data });
  }
  update(id: string, data: any) {
    return this.prisma.task.update({ where: { id }, data });
  }
  remove(id: string) {
    return this.prisma.task.delete({ where: { id } });
  }
}
