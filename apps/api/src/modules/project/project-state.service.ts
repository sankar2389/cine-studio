import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

/**
 * ProjectStateService — derives the current workflow phase + gate status from
 * existing data. Inspired by codeywood's gated state machine.
 *
 * Deliberately stateless (no ProjectState model). The state is computed on
 * read, so any data change implicitly updates the state.
 */

export type Phase =
  | "INITIALIZED"
  | "WRITING"
  | "BREAKDOWN"
  | "SHOT_LIST"
  | "STORYBOARDING"
  | "VIDEO_GEN"
  | "AUDIO"
  | "READY_TO_EXPORT"
  | "EXPORTED";

export interface Gate {
  key: string;
  label: string;
  status: "OPEN" | "PARTIAL" | "CLOSED";
  current: number;
  required: number;
  hint?: string;
}

export interface ProjectStateSnapshot {
  projectId: string;
  phase: Phase;
  phaseProgress: number; // 0..1 within the current phase
  phaseLabel: string;
  nextActionLabel: string;
  nextActionHref: string;
  gates: Gate[];
}

@Injectable()
export class ProjectStateService {
  constructor(private readonly prisma: PrismaService) {}

  async snapshot(
    projectId: string,
    projectSlug?: string,
  ): Promise<ProjectStateSnapshot> {
    const [
      sceneCount,
      characterCount,
      breakdownCount,
      shotCount,
      selectedBoardCount,
      videoClipCount,
      audioClipCount,
      exportCount,
    ] = await Promise.all([
      this.prisma.scene.count({ where: { projectId } }),
      this.prisma.character.count({ where: { projectId } }),
      this.prisma.breakdownElement.count({ where: { projectId } }),
      this.prisma.shot.count({ where: { projectId } }),
      this.prisma.storyboard.count({ where: { projectId, isSelected: true } }),
      this.prisma.videoClip.count({
        where: { projectId, status: "SUCCEEDED" },
      }),
      this.prisma.audioClip.count({
        where: { projectId, status: "SUCCEEDED" },
      }),
      this.prisma.nleExport.count({ where: { projectId } }),
    ]);

    const slug =
      projectSlug ||
      (
        await this.prisma.project.findUnique({
          where: { id: projectId },
          select: { slug: true },
        })
      )?.slug ||
      projectId;
    const base = `/projects/${slug}`;

    const gates: Gate[] = [
      gate(
        "WRITE",
        "Screenplay parsed",
        sceneCount,
        1,
        sceneCount > 0 ? "CLOSED" : "OPEN",
        "Upload or paste a screenplay",
      ),
      gate(
        "BREAKDOWN",
        "Breakdown extracted",
        characterCount + breakdownCount,
        5,
        characterCount + breakdownCount >= 5
          ? "CLOSED"
          : characterCount > 0
            ? "PARTIAL"
            : "OPEN",
        "Run AI breakdown",
      ),
      gate(
        "SHOT_LIST",
        "Shot list drafted",
        shotCount,
        Math.max(3, sceneCount),
        shotCount >= Math.max(3, sceneCount)
          ? "CLOSED"
          : shotCount > 0
            ? "PARTIAL"
            : "OPEN",
        "Generate shots per scene",
      ),
      gate(
        "STORYBOARDS",
        "Storyboards selected",
        selectedBoardCount,
        shotCount,
        selectedBoardCount >= shotCount && shotCount > 0
          ? "CLOSED"
          : selectedBoardCount > 0
            ? "PARTIAL"
            : "OPEN",
        "Generate & select a board per shot",
      ),
      gate(
        "VIDEO",
        "Video clips rendered",
        videoClipCount,
        shotCount,
        videoClipCount >= shotCount && shotCount > 0
          ? "CLOSED"
          : videoClipCount > 0
            ? "PARTIAL"
            : "OPEN",
        "Image-to-video per shot",
      ),
      gate(
        "AUDIO",
        "Audio added",
        audioClipCount,
        1,
        audioClipCount > 0 ? "CLOSED" : "OPEN",
        "Add voiceover, music, or SFX",
      ),
      gate(
        "EXPORT",
        "NLE export",
        exportCount,
        1,
        exportCount > 0 ? "CLOSED" : "OPEN",
        "Export FCPXML / CapCut / EDL",
      ),
    ];

    // Phase = first non-CLOSED gate
    const firstOpen = gates.find((g) => g.status !== "CLOSED");
    const phase: Phase = firstOpen
      ? firstOpen.key === "WRITE"
        ? sceneCount === 0
          ? "INITIALIZED"
          : "WRITING"
        : firstOpen.key === "BREAKDOWN"
          ? "BREAKDOWN"
          : firstOpen.key === "SHOT_LIST"
            ? "SHOT_LIST"
            : firstOpen.key === "STORYBOARDS"
              ? "STORYBOARDING"
              : firstOpen.key === "VIDEO"
                ? "VIDEO_GEN"
                : firstOpen.key === "AUDIO"
                  ? "AUDIO"
                  : "READY_TO_EXPORT"
      : "EXPORTED";

    const phaseProgress = firstOpen
      ? firstOpen.required > 0
        ? Math.min(1, firstOpen.current / firstOpen.required)
        : 0
      : 1;

    const nextActionHrefMap: Record<string, string> = {
      WRITE: `${base}/write/screenplays`,
      BREAKDOWN: `${base}/breakdown`,
      SHOT_LIST: `${base}/visualize/shots`,
      STORYBOARDS: `${base}/visualize/storyboards`,
      VIDEO: `${base}/visualize/videos`,
      AUDIO: `${base}/visualize/audio`,
      EXPORT: `${base}/shoot/export`,
    };

    return {
      projectId,
      phase,
      phaseProgress,
      phaseLabel: phase.replace(/_/g, " "),
      nextActionLabel: firstOpen?.hint || "Project complete",
      nextActionHref: firstOpen ? nextActionHrefMap[firstOpen.key] : base,
      gates,
    };
  }
}

function gate(
  key: string,
  label: string,
  current: number,
  required: number,
  status: Gate["status"],
  hint?: string,
): Gate {
  return { key, label, status, current, required, hint };
}
