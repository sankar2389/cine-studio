import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { mkdtemp, writeFile, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { spawn } from "child_process";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import { GenerationStatus, MediaKind } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";
import { MediaService } from "../../media/media.service";
import { AI_QUEUE, JOB_KINDS } from "../queue.constants";
import { StitchScenePrevisJobData } from "../dto";

/**
 * Stitches all SUCCEEDED VideoClips for a scene (ordered by Shot.orderIndex) into a single
 * scene previs MP4 via ffmpeg concat. Output is uploaded to MinIO and saved as a MediaAsset.
 */
@Injectable()
@Processor(AI_QUEUE, { concurrency: 1 })
export class StitchProcessor extends WorkerHost {
  private readonly logger = new Logger(StitchProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    if (job.name !== JOB_KINDS.STITCH_SCENE_PREVIS) return;
    return this.run(job as Job<StitchScenePrevisJobData>);
  }

  private async run(job: Job<StitchScenePrevisJobData>) {
    const { sceneId, userId } = job.data;
    const scene = await this.prisma.scene.findUnique({
      where: { id: sceneId },
      include: {
        project: true,
        shots: {
          orderBy: { orderIndex: "asc" },
          include: {
            videoClips: { where: { status: GenerationStatus.SUCCEEDED } },
          },
        },
      },
    });
    if (!scene) throw new Error("Scene not found");

    const clipUrls = scene.shots
      .map((s) => s.videoClips[0]?.videoUrl)
      .filter((u): u is string => !!u);

    if (clipUrls.length < 2) {
      this.logger.warn(
        `Scene ${sceneId} has <2 successful clips, skipping stitch`,
      );
      return;
    }

    const work = await mkdtemp(join(tmpdir(), "cine-stitch-"));
    try {
      const localPaths: string[] = [];
      for (let i = 0; i < clipUrls.length; i++) {
        const res = await fetch(clipUrls[i]);
        if (!res.ok)
          throw new Error(`Failed to download ${clipUrls[i]}: ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const p = join(work, `clip-${String(i).padStart(3, "0")}.mp4`);
        await writeFile(p, buf);
        localPaths.push(p);
        await job.updateProgress(Math.round(((i + 1) / clipUrls.length) * 50));
      }

      const listFile = join(work, "concat.txt");
      await writeFile(
        listFile,
        localPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
      );
      const outPath = join(work, "scene-previs.mp4");

      await new Promise<void>((resolve, reject) => {
        const args = [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          listFile,
          "-c",
          "copy",
          outPath,
        ];
        const proc = spawn(
          (ffmpegPath as any).path || (ffmpegPath as any),
          args,
        );
        let stderr = "";
        proc.stderr.on("data", (c) => {
          stderr += c.toString();
        });
        proc.on("error", reject);
        proc.on("exit", (code) =>
          code === 0
            ? resolve()
            : reject(new Error(`ffmpeg exit ${code}: ${stderr.slice(-500)}`)),
        );
      });

      await job.updateProgress(80);

      const out = await readFile(outPath);
      const asset = await this.media.upload({
        uploaderId: userId,
        projectId: scene.projectId,
        kind: MediaKind.GENERATED_VIDEO,
        filename: `scene-${scene.sceneNumber}-previs.mp4`,
        mimeType: "video/mp4",
        buffer: out,
      });

      await job.updateProgress(100);
      return { mediaAssetId: asset.id, url: asset.url };
    } finally {
      await rm(work, { recursive: true, force: true }).catch(() => null);
    }
  }
}
