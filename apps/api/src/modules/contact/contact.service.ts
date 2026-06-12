import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class ContactService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string, projectId?: string) {
    return this.prisma.contact.findMany({
      where: { ownerId: userId, ...(projectId ? { projectId } : {}) },
      orderBy: { name: "asc" },
    });
  }
  create(userId: string, data: any) {
    return this.prisma.contact.create({ data: { ...data, ownerId: userId } });
  }
  update(id: string, data: any) {
    return this.prisma.contact.update({ where: { id }, data });
  }
  remove(id: string) {
    return this.prisma.contact.delete({ where: { id } });
  }
}
