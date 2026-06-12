import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class LocationService {
  constructor(private readonly prisma: PrismaService) {}
  list(projectId: string) {
    return this.prisma.location.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
    });
  }
  create(projectId: string, data: any) {
    return this.prisma.location.create({ data: { ...data, projectId } });
  }
  update(id: string, data: any) {
    return this.prisma.location.update({ where: { id }, data });
  }
  remove(id: string) {
    return this.prisma.location.delete({ where: { id } });
  }
}
