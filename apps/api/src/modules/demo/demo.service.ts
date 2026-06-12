import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { readFile } from "fs/promises";
import { join } from "path";
import { PrismaService } from "@common/database/prisma.service";
import { ScreenplayService } from "../screenplay/screenplay.service";

/**
 * Resolve `samples/screenplays/Interstellar.pdf` from anywhere the API might run:
 *   - dev (nx serve api): cwd = workspace root → samples/...
 *   - prod (node dist/apps/api/main.js): __dirname is several levels deep
 * Walk up from __dirname until we find one.
 */
function findSamplePath(filename: string): string {
  const candidates = [
    join(process.cwd(), "samples", "screenplays", filename),
    join(process.cwd(), "..", "..", "samples", "screenplays", filename),
    join(
      __dirname,
      "..",
      "..",
      "..",
      "..",
      "..",
      "samples",
      "screenplays",
      filename,
    ),
  ];
  return candidates[0]; // first one wins; readFile will throw NotFound if all fail
}

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly screenplay: ScreenplayService,
  ) {}

  /**
   * Load the canonical INTERSTELLAR sample project. The source file lives at
   * `samples/screenplays/Interstellar.pdf` (project root). The DemoService reads
   * it at runtime, hands it to the screenplay importer, then seeds a small set
   * of contacts/locations/tasks so Plan + Shoot pages have something to show.
   *
   * Idempotent — re-clicking returns the existing project rather than creating
   * a duplicate.
   */
  async loadInterstellar(userId: string) {
    const existing = await this.prisma.project.findFirst({
      where: { ownerId: userId, slug: { startsWith: "interstellar" } },
      include: { _count: { select: { scenes: true, characters: true } } },
    });
    if (existing) {
      this.logger.log(`Reusing existing INTERSTELLAR demo (${existing.slug})`);
      return { reused: true, project: existing };
    }

    const project = await this.prisma.project.create({
      data: {
        ownerId: userId,
        title: "Interstellar (sample)",
        slug: "interstellar",
        type: "FEATURE_FILM",
        status: "PRE_PRODUCTION",
        logline:
          "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
        synopsis:
          "In a near-future Earth ravaged by blight and dust storms, ex-NASA pilot Cooper is recruited to lead an interstellar " +
          "mission through a newly-discovered wormhole near Saturn. He must leave his daughter Murph behind to find a habitable " +
          "planet for humanity. The crew faces relativistic time dilation, alien worlds, and the limits of love and physics.",
        genre: ["sci-fi", "drama", "adventure"],
        currency: "INR",
        members: { create: { userId, role: "OWNER" } },
      },
    });

    // Read the PDF + run it through the same importer drag-drop uses
    const pdfPath = findSamplePath("Interstellar.pdf");
    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await readFile(pdfPath);
    } catch (e: any) {
      throw new NotFoundException(
        `Sample screenplay not found at ${pdfPath}. Place Interstellar.pdf at samples/screenplays/Interstellar.pdf and retry.`,
      );
    }
    await this.screenplay.importFromFile(
      project.id,
      {
        originalname: "Interstellar.pdf",
        mimetype: "application/pdf",
        buffer: pdfBuffer,
      },
      "Interstellar — Jonathan & Christopher Nolan",
    );

    // Seed contacts (canonical Interstellar cast)
    await this.prisma.contact.createMany({
      data: [
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Cooper",
          role: "Cooper",
          department: "Cast",
          notes: "Ex-NASA pilot, widower, lead",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Brand (Amelia)",
          role: "Amelia Brand",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Murph (young)",
          role: "Murph (10)",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Murph (adult)",
          role: "Murph (adult)",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Professor Brand",
          role: "Prof. Brand",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Tom",
          role: "Tom",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CAST",
          name: "Donald",
          role: "Donald (grandfather)",
          department: "Cast",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CREW",
          name: "DP — TBD",
          role: "Director of Photography",
          department: "Camera",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CREW",
          name: "VFX Supervisor — TBD",
          role: "VFX Supervisor",
          department: "VFX",
        },
        {
          ownerId: userId,
          projectId: project.id,
          type: "CREW",
          name: "Composer — TBD",
          role: "Composer",
          department: "Music",
        },
      ],
    });

    // Seed locations
    await this.prisma.location.createMany({
      data: [
        {
          projectId: project.id,
          name: "Cooper's Farmhouse",
          country: "USA",
          notes:
            "Dusty corn farm, midwestern feel. Practical + interior MX2 setup.",
        },
        {
          projectId: project.id,
          name: "Cornfields",
          country: "USA",
          notes: "Real corn (story-driven blight). Drone + low-angle dolly.",
        },
        {
          projectId: project.id,
          name: "NORAD / NASA Underground Facility",
          country: "USA",
          notes: "Classified base. Sound stage build.",
        },
        {
          projectId: project.id,
          name: "Endurance — Spacecraft Interior",
          notes: "Ring station set with rotating gravity. Sound stage.",
        },
        {
          projectId: project.id,
          name: "Miller's Planet (Water World)",
          notes:
            "Shallow water + tidal wave VFX. Iceland exteriors for crew shots.",
        },
        {
          projectId: project.id,
          name: "Mann's Planet (Ice World)",
          notes: "Glacier exteriors. Iceland.",
        },
        {
          projectId: project.id,
          name: "Tesseract",
          notes: "Pure VFX environment.",
        },
      ],
    });

    // Seed tasks
    const now = new Date();
    const day = (n: number) => new Date(now.getTime() + n * 86_400_000);
    await this.prisma.task.createMany({
      data: [
        {
          projectId: project.id,
          assigneeId: userId,
          title: "Run AI breakdown extraction",
          status: "TODO",
          priority: "HIGH",
          dueAt: day(1),
          description:
            'Click "Run AI extraction" on the Breakdown page to populate characters and elements.',
        },
        {
          projectId: project.id,
          assigneeId: userId,
          title: "Storyboard cornfield chase (Scene 1)",
          status: "TODO",
          priority: "HIGH",
          dueAt: day(2),
        },
        {
          projectId: project.id,
          assigneeId: userId,
          title: "Scout Iceland for Miller's & Mann's planets",
          status: "TODO",
          priority: "MEDIUM",
          dueAt: day(30),
        },
        {
          projectId: project.id,
          assigneeId: userId,
          title: "VFX vendor RFP — wormhole + tesseract",
          status: "IN_PROGRESS",
          priority: "URGENT",
          dueAt: day(14),
        },
        {
          projectId: project.id,
          assigneeId: userId,
          title: "Composer brief (Hans Zimmer-style)",
          status: "TODO",
          priority: "MEDIUM",
          dueAt: day(21),
        },
      ],
    });

    const refreshed = await this.prisma.project.findUnique({
      where: { id: project.id },
      include: {
        _count: {
          select: {
            scenes: true,
            characters: true,
            contacts: true,
            locations: true,
            tasks: true,
          },
        },
      },
    });
    return { reused: false, project: refreshed };
  }
}
