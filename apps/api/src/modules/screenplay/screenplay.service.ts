import { Injectable, NotFoundException } from "@nestjs/common";
import { ScreenplayFormat } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { parseFountain, ParsedScene } from "./fountain-parser";
import { importScreenplay } from "./parsers";

@Injectable()
export class ScreenplayService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    projectId: string,
    args: {
      title: string;
      format: ScreenplayFormat;
      rawText: string;
      sourceUrl?: string;
    },
  ) {
    const screenplay = await this.prisma.screenplay.create({
      data: {
        projectId,
        title: args.title,
        format: args.format,
        rawText: args.rawText,
        sourceUrl: args.sourceUrl,
        wordCount: args.rawText.split(/\s+/).length,
      },
    });
    await this.parseAndPersist(screenplay.id);
    return this.getById(screenplay.id);
  }

  /**
   * Import from an uploaded PDF / FDX / Fountain / TXT file.
   * Detects the format, parses scenes, and writes everything in one go.
   */
  async importFromFile(
    projectId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer },
    title?: string,
  ) {
    const result = await importScreenplay({
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });

    const screenplay = await this.prisma.screenplay.create({
      data: {
        projectId,
        title: title || file.originalname.replace(/\.[^.]+$/, ""),
        format: result.format,
        rawText: result.rawText,
        wordCount: result.rawText.split(/\s+/).filter(Boolean).length,
        pageCount: result.pageCount,
        parsedAt: new Date(),
      },
    });

    await this.persistScenes(screenplay.id, projectId, result.scenes);
    return this.getById(screenplay.id);
  }

  async getById(id: string) {
    const sp = await this.prisma.screenplay.findUnique({
      where: { id },
      include: { scenes: { orderBy: { orderIndex: "asc" } } },
    });
    if (!sp) throw new NotFoundException("Screenplay not found");
    return sp;
  }

  /**
   * Update screenplay rawText (from the WYSIWYG editor) and optionally
   * re-derive its scenes. Called by the autosave loop while editing.
   */
  async updateContent(
    id: string,
    args: { rawText?: string; title?: string; reparse?: boolean },
  ) {
    const sp = await this.prisma.screenplay.findUnique({ where: { id } });
    if (!sp) throw new NotFoundException("Screenplay not found");
    await this.prisma.screenplay.update({
      where: { id },
      data: {
        rawText: args.rawText !== undefined ? args.rawText : sp.rawText,
        title: args.title ?? sp.title,
        wordCount:
          args.rawText !== undefined
            ? args.rawText.split(/\s+/).filter(Boolean).length
            : sp.wordCount,
        version:
          args.rawText !== undefined && args.rawText !== sp.rawText
            ? sp.version + 1
            : sp.version,
      },
    });
    if (args.reparse !== false && args.rawText !== undefined) {
      await this.parseAndPersist(id);
    }
    return this.getById(id);
  }

  /** Delete a screenplay. Its scenes cascade-delete via the FK; shots/storyboards
   *  belong to the project (not the screenplay) so they're preserved. */
  async remove(id: string) {
    const sp = await this.prisma.screenplay.findUnique({ where: { id } });
    if (!sp) throw new NotFoundException("Screenplay not found");
    await this.prisma.screenplay.delete({ where: { id } });
    return { success: true, id };
  }

  async listForProject(projectId: string) {
    return this.prisma.screenplay.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { scenes: true } } },
    });
  }

  async parseAndPersist(screenplayId: string) {
    const sp = await this.prisma.screenplay.findUnique({
      where: { id: screenplayId },
    });
    if (!sp || !sp.rawText) return;
    const parsed: ParsedScene[] = parseFountain(sp.rawText);
    await this.persistScenes(sp.id, sp.projectId, parsed);
    await this.prisma.screenplay.update({
      where: { id: screenplayId },
      data: {
        parsedAt: new Date(),
        pageCount: Math.ceil(sp.rawText.length / 4000),
      },
    });
  }

  private async persistScenes(
    screenplayId: string,
    projectId: string,
    scenes: ParsedScene[],
  ) {
    await this.prisma.scene.deleteMany({ where: { screenplayId } });
    if (!scenes.length) return;

    // Avoid collisions with scenes from other screenplays in the same project
    const existingNumbers = await this.prisma.scene.findMany({
      where: { projectId },
      select: { sceneNumber: true },
    });
    const used = new Set(existingNumbers.map((s) => s.sceneNumber));

    const data = scenes.map((s, idx) => {
      let num = s.sceneNumber || String(idx + 1);
      while (used.has(num))
        num = `${num}.${Math.random().toString(36).slice(2, 5)}`;
      used.add(num);
      return {
        projectId,
        screenplayId,
        sceneNumber: num,
        orderIndex: idx,
        intExt: s.intExt,
        locationLabel: s.locationLabel,
        timeOfDay: s.timeOfDay,
        heading: s.heading,
        content: s.content,
      };
    });
    await this.prisma.scene.createMany({ data });
  }
}
