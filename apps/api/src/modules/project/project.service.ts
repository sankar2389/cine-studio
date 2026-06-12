import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";
import { CreateProjectDto, UpdateProjectDto } from "./dto/project.dto";

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

@Injectable()
export class ProjectService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateProjectDto) {
    const baseSlug = slugify(dto.title) || "untitled";
    let slug = baseSlug;
    let i = 1;
    while (await this.prisma.project.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${i++}`;
    }
    return this.prisma.project.create({
      data: {
        ownerId: userId,
        title: dto.title,
        slug,
        type: dto.type,
        logline: dto.logline,
        synopsis: dto.synopsis,
        genre: dto.genre ?? [],
        shootStart: dto.shootStart ? new Date(dto.shootStart) : undefined,
        shootEnd: dto.shootEnd ? new Date(dto.shootEnd) : undefined,
        budgetMinor: dto.budgetMinor ? BigInt(dto.budgetMinor) : undefined,
        currency: dto.currency,
        visualStyleRef: dto.visualStyleRef,
        members: { create: { userId, role: "OWNER" } },
      },
    });
  }

  async list(userId: string) {
    return this.prisma.project.findMany({
      where: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: {
            scenes: true,
            shots: true,
            storyboards: true,
            videoClips: true,
          },
        },
      },
    });
  }

  /**
   * Accepts either a CUID or a slug.
   * Web URLs use slugs (/projects/my-film), MCP tools use ids — both work.
   */
  async getById(userId: string, idOrSlug: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        AND: [
          { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
          { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        ],
      },
      include: {
        _count: {
          select: {
            scenes: true,
            shots: true,
            storyboards: true,
            videoClips: true,
            characters: true,
            locations: true,
          },
        },
      },
    });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  async update(userId: string, idOrSlug: string, dto: UpdateProjectDto) {
    const existing = await this.getById(userId, idOrSlug);
    return this.prisma.project.update({
      where: { id: existing.id },
      data: {
        ...dto,
        budgetMinor:
          dto.budgetMinor !== undefined ? BigInt(dto.budgetMinor) : undefined,
        shootStart: dto.shootStart ? new Date(dto.shootStart) : undefined,
        shootEnd: dto.shootEnd ? new Date(dto.shootEnd) : undefined,
      },
    });
  }

  async remove(userId: string, idOrSlug: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        ownerId: userId,
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
    });
    if (!project)
      throw new NotFoundException("Project not found or not owned by you");

    // Cascade tables that the Prisma schema has marked SetNull (Task, Contact,
    // MediaAsset, AIJob) — without this they'd orphan and clutter the global
    // /tasks list etc. AIJob stays for audit trail; the rest goes.
    await this.prisma.$transaction([
      this.prisma.task.deleteMany({ where: { projectId: project.id } }),
      this.prisma.contact.deleteMany({ where: { projectId: project.id } }),
      this.prisma.mediaAsset.deleteMany({ where: { projectId: project.id } }),
      this.prisma.project.delete({ where: { id: project.id } }),
    ]);
    return { success: true };
  }

  /** Sweep — delete tasks/contacts/media whose projectId no longer points anywhere.
   *  Useful one-shot after the schema cascade fix; safe to call any time. */
  async cleanupOrphans() {
    const [orphanTasks, orphanContacts, orphanMedia] = await Promise.all([
      this.prisma.task.deleteMany({ where: { projectId: null } }),
      this.prisma.contact.deleteMany({ where: { projectId: null } }),
      this.prisma.mediaAsset.deleteMany({ where: { projectId: null } }),
    ]);
    return {
      orphanTasks: orphanTasks.count,
      orphanContacts: orphanContacts.count,
      orphanMedia: orphanMedia.count,
    };
  }
}
