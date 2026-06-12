import { Injectable } from "@nestjs/common";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { MediaKind } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { MediaService } from "../media/media.service";

@Injectable()
export class CallSheetPdfService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async render(callSheetId: string, userId: string) {
    const sheet = await this.prisma.callSheet.findUnique({
      where: { id: callSheetId },
      include: {
        project: true,
        location: true,
        scenes: {
          include: {
            scene: { include: { breakdowns: { include: { element: true } } } },
          },
          orderBy: { orderIndex: "asc" },
        },
        contacts: { include: { contact: true } },
      },
    });
    if (!sheet) throw new Error("Call sheet not found");

    const doc = new jsPDF({ unit: "pt", format: "a4" });

    doc.setFontSize(18);
    doc.text(sheet.project.title, 40, 50);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(`Call Sheet — Day ${sheet.shootDay}`, 40, 68);
    doc.text(new Date(sheet.shootDate).toDateString(), 40, 82);
    if (sheet.location) doc.text(`Location: ${sheet.location.name}`, 40, 96);
    if (sheet.generalCallTime)
      doc.text(
        `General call: ${new Date(sheet.generalCallTime).toLocaleTimeString()}`,
        300,
        96,
      );

    autoTable(doc, {
      startY: 120,
      head: [["Scene", "INT/EXT", "Location", "Time", "Pages", "Cast"]],
      body: sheet.scenes.map(({ scene }) => [
        scene.sceneNumber,
        scene.intExt,
        scene.locationLabel,
        scene.timeOfDay,
        scene.pageStart && scene.pageEnd
          ? `${scene.pageStart}-${scene.pageEnd}`
          : "-",
        scene.breakdowns
          .filter((b) => b.element.category === "CAST")
          .map((b) => b.element.name)
          .join(", ") || "-",
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [70, 50, 130] },
    });

    if (sheet.contacts.length) {
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [["Name", "Role", "Phone", "Call Time"]],
        body: sheet.contacts.map(({ contact, callTime }) => [
          contact.name,
          contact.role || "-",
          contact.phone || "-",
          callTime ? new Date(callTime).toLocaleTimeString() : "-",
        ]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [70, 50, 130] },
      });
    }

    if (sheet.notes) {
      const y = (doc as any).lastAutoTable.finalY + 24;
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.text("Notes", 40, y);
      doc.setFontSize(9);
      doc.setTextColor(80);
      doc.text(doc.splitTextToSize(sheet.notes, 515) as string[], 40, y + 14);
    }

    const buffer = Buffer.from(doc.output("arraybuffer"));
    const asset = await this.media.upload({
      uploaderId: userId,
      projectId: sheet.projectId,
      kind: MediaKind.DOCUMENT,
      filename: `callsheet-day${sheet.shootDay}.pdf`,
      mimeType: "application/pdf",
      buffer,
    });
    await this.prisma.callSheet.update({
      where: { id: sheet.id },
      data: { pdfUrl: asset.url },
    });
    return { url: asset.url, mediaAssetId: asset.id };
  }
}
