import { Injectable, NotFoundException } from "@nestjs/common";
import { NleExportFormat } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { MediaService } from "../media/media.service";

/**
 * NleExportService — emits an editable timeline for downstream NLEs.
 *
 * Supported:
 *  - FCPXML 1.10 — opens in Final Cut Pro X, DaVinci Resolve, Premiere (via import)
 *  - CapCut JSON — best-effort draft format for CapCut / Jianying
 *  - EDL (CMX 3600) — minimal text edit decision list
 *
 * Inspired by ArcReel's jianying_draft_service. Avoids the need to build a
 * timeline editor in-app — users open the export in whatever tool they prefer.
 */
@Injectable()
export class NleExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async export(projectId: string, format: NleExportFormat, userId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        scenes: {
          orderBy: { orderIndex: "asc" },
          include: {
            shots: {
              orderBy: { orderIndex: "asc" },
              include: {
                videoClips: {
                  where: { status: "SUCCEEDED" },
                  orderBy: { variantIndex: "desc" },
                },
              },
            },
          },
        },
        audioClips: {
          where: { status: "SUCCEEDED" },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!project) throw new NotFoundException();

    // Flatten to a timeline of clips (one per shot — selected variant, else first SUCCEEDED).
    const clips: Array<{
      shotId: string;
      url: string;
      durationSec: number;
      sceneNumber: string;
      shotNumber: string;
    }> = [];
    for (const scene of project.scenes) {
      for (const shot of scene.shots) {
        const selected =
          shot.videoClips.find((c) => c.isSelected) ?? shot.videoClips[0];
        if (!selected?.videoUrl) continue;
        clips.push({
          shotId: shot.id,
          url: selected.videoUrl,
          durationSec: selected.durationSec ?? shot.durationSec ?? 5,
          sceneNumber: scene.sceneNumber,
          shotNumber: shot.shotNumber,
        });
      }
    }
    if (!clips.length)
      throw new Error("Project has no successful video clips to export");

    const audioClips = project.audioClips
      .map((a) => ({
        url: a.audioUrl!,
        kind: a.kind,
        durationSec: a.durationSec ?? 4,
      }))
      .filter((a) => a.url);

    const totalDurSec = clips.reduce((a, c) => a + c.durationSec, 0);
    let content: string;
    let extension: string;
    let mime: string;

    if (format === "FCPXML") {
      content = this.renderFCPXML(project.title, clips, audioClips);
      extension = "fcpxml";
      mime = "application/xml";
    } else if (format === "CAPCUT_JSON") {
      content = JSON.stringify(
        this.renderCapCutDraft(project.title, clips, audioClips),
        null,
        2,
      );
      extension = "json";
      mime = "application/json";
    } else {
      content = this.renderEDL(project.title, clips);
      extension = "edl";
      mime = "text/plain";
    }

    const asset = await this.media.upload({
      uploaderId: userId,
      projectId,
      kind: "DOCUMENT" as any,
      filename: `${project.slug}.${extension}`,
      mimeType: mime,
      buffer: Buffer.from(content, "utf-8"),
    });

    const rec = await this.prisma.nleExport.create({
      data: {
        projectId,
        format,
        fileUrl: asset.url,
        fileSize: asset.byteSize,
        clipCount: clips.length,
        audioCount: audioClips.length,
        totalDurSec,
      },
    });

    return { ...rec, downloadUrl: asset.url };
  }

  list(projectId: string) {
    return this.prisma.nleExport.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });
  }

  // ===== Renderers =====

  /**
   * FCPXML 1.10 — supports a video lane (one clip per shot) plus audio lanes.
   * Frame rate hard-coded to 24fps; conform-rate handles transcode at import time.
   */
  private renderFCPXML(
    title: string,
    clips: Array<{
      shotId: string;
      url: string;
      durationSec: number;
      sceneNumber: string;
      shotNumber: string;
    }>,
    audio: Array<{ url: string; kind: string; durationSec: number }>,
  ): string {
    const FPS = 24;
    const r = (sec: number) => `${Math.round(sec * FPS)}/${FPS}s`;

    const assets = [
      ...clips.map(
        (c, i) =>
          `      <asset id="v${i}" name="${escapeXml(`S${c.sceneNumber}_Sh${c.shotNumber}`)}" src="${escapeXml(c.url)}" hasVideo="1" format="r1" videoSources="1" hasAudio="0" start="0s" duration="${r(c.durationSec)}"/>`,
      ),
      ...audio.map(
        (a, i) =>
          `      <asset id="a${i}" name="${escapeXml(a.kind)}" src="${escapeXml(a.url)}" hasAudio="1" audioSources="1" hasVideo="0" start="0s" duration="${r(a.durationSec)}"/>`,
      ),
    ].join("\n");

    // Video spine
    let offset = 0;
    const spineClips = clips
      .map((c, i) => {
        const x = `      <asset-clip name="${escapeXml(`S${c.sceneNumber}_Sh${c.shotNumber}`)}" offset="${r(offset)}" ref="v${i}" duration="${r(c.durationSec)}" lane="0"/>`;
        offset += c.durationSec;
        return x;
      })
      .join("\n");

    // Audio lane (parallel, starting at 0)
    let aOffset = 0;
    const audioLane = audio
      .map((a, i) => {
        const x = `      <asset-clip name="${escapeXml(a.kind)}" offset="${r(aOffset)}" ref="a${i}" duration="${r(a.durationSec)}" lane="-1"/>`;
        aOffset += a.durationSec;
        return x;
      })
      .join("\n");

    const totalDur = clips.reduce((a, c) => a + c.durationSec, 0);

    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat1080p24" frameDuration="1/24s" width="1920" height="1080"/>
${assets}
  </resources>
  <library>
    <event name="${escapeXml(title)}">
      <project name="${escapeXml(title)}">
        <sequence format="r1" duration="${r(totalDur)}" tcStart="0s" tcFormat="NDF">
          <spine>
${spineClips}
${audioLane}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
  }

  /**
   * CapCut draft JSON — minimal envelope. CapCut's format is undocumented; this
   * is a best-effort that gives you a starting point. You may need to open in
   * CapCut and re-link media if the URL scheme is not supported locally.
   */
  private renderCapCutDraft(
    title: string,
    clips: Array<{
      shotId: string;
      url: string;
      durationSec: number;
      sceneNumber: string;
      shotNumber: string;
    }>,
    audio: Array<{ url: string; kind: string; durationSec: number }>,
  ) {
    const FPS = 24;
    let videoOffset = 0;
    const videoTracks = clips.map((c, i) => {
      const start = videoOffset;
      videoOffset += c.durationSec;
      return {
        id: `v_${i}`,
        type: "video",
        material_id: `m_v_${i}`,
        source: c.url,
        scene: c.sceneNumber,
        shot: c.shotNumber,
        track_start_us: Math.round(start * 1_000_000),
        duration_us: Math.round(c.durationSec * 1_000_000),
      };
    });
    let audioOffset = 0;
    const audioTracks = audio.map((a, i) => {
      const start = audioOffset;
      audioOffset += a.durationSec;
      return {
        id: `a_${i}`,
        type: "audio",
        material_id: `m_a_${i}`,
        source: a.url,
        kind: a.kind,
        track_start_us: Math.round(start * 1_000_000),
        duration_us: Math.round(a.durationSec * 1_000_000),
      };
    });

    return {
      version: 1,
      title,
      fps: FPS,
      tracks: { video: videoTracks, audio: audioTracks },
      generator: "cine-studio",
      notes:
        "Best-effort CapCut draft. May require re-linking media on import.",
    };
  }

  /** CMX 3600 EDL — minimal cuts-only export. Universally accepted by NLEs as a fallback. */
  private renderEDL(
    title: string,
    clips: Array<{
      shotId: string;
      url: string;
      durationSec: number;
      sceneNumber: string;
      shotNumber: string;
    }>,
  ): string {
    const FPS = 24;
    let recordIn = 0;
    const lines: string[] = [`TITLE: ${title}`, `FCM: NON-DROP FRAME`, ""];
    clips.forEach((c, i) => {
      const sIn = secsToTC(0, FPS);
      const sOut = secsToTC(c.durationSec, FPS);
      const rIn = secsToTC(recordIn, FPS);
      const rOut = secsToTC(recordIn + c.durationSec, FPS);
      recordIn += c.durationSec;
      lines.push(
        `${String(i + 1).padStart(3, "0")}  ${`S${c.sceneNumber}_${c.shotNumber}`.slice(0, 8).padEnd(8)} V     C        ${sIn} ${sOut} ${rIn} ${rOut}`,
      );
      lines.push(`* FROM CLIP NAME: ${c.url}`);
      lines.push("");
    });
    return lines.join("\n");
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function secsToTC(sec: number, fps: number): string {
  const totalFrames = Math.round(sec * fps);
  const ff = totalFrames % fps;
  const total = Math.floor(totalFrames / fps);
  const ss = total % 60;
  const mm = Math.floor(total / 60) % 60;
  const hh = Math.floor(total / 3600);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(hh)}:${p(mm)}:${p(ss)}:${p(ff)}`;
}
