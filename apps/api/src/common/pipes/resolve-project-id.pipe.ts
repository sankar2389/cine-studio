import { Injectable, NotFoundException, PipeTransform } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";

/**
 * Resolves a `:projectId` URL param to the project's CUID.
 *
 * Web URLs use slugs (`/projects/my-film`) — without this pipe, the slug gets
 * forwarded into the service as the projectId, and any `prisma.something.create({ data: { projectId } })`
 * fails with P2003 (foreign key violation) because the Project FK expects a CUID.
 *
 * Apply at the param level:
 *
 *   @Param('projectId', ResolveProjectIdPipe) projectId: string
 *
 * Pure resolution — no access control. Downstream service queries still scope
 * by user/membership.
 */
@Injectable()
export class ResolveProjectIdPipe implements PipeTransform<
  string,
  Promise<string>
> {
  constructor(private readonly prisma: PrismaService) {}

  async transform(value: string): Promise<string> {
    if (!value) throw new NotFoundException("Missing projectId");
    // CUID v1 (Prisma default): starts with `c`, 24-30 lowercase alphanumerics.
    if (/^c[a-z0-9]{20,}$/.test(value)) return value;

    const p = await this.prisma.project.findUnique({
      where: { slug: value },
      select: { id: true },
    });
    if (!p) throw new NotFoundException(`Project not found: ${value}`);
    return p.id;
  }
}
