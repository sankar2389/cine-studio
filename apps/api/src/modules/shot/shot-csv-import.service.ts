import { Injectable, NotFoundException } from "@nestjs/common";
import { parse as csvParse } from "papaparse";
import { CameraAngle, CameraMovement, ShotType } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";

interface CsvShotRow {
  scene?: string;
  scene_number?: string;
  sceneNumber?: string;
  shot?: string;
  shot_number?: string;
  shotNumber?: string;
  type?: string;
  shot_type?: string;
  shotType?: string;
  angle?: string;
  camera_angle?: string;
  cameraAngle?: string;
  movement?: string;
  camera_movement?: string;
  cameraMovement?: string;
  lens?: string;
  lens_mm?: string;
  lensMM?: string;
  description?: string;
  desc?: string;
  action?: string;
  duration?: string;
  durationSec?: string;
  notes?: string;
}

/**
 * Imports a CSV exported from StudioBinder / Filmustage / a spreadsheet template.
 * Columns are matched loosely — both snake_case and camelCase, common aliases.
 * Unknown columns are ignored. The first row of the CSV must be a header.
 */
@Injectable()
export class ShotCsvImportService {
  constructor(private readonly prisma: PrismaService) {}

  async importForProject(projectId: string, csv: string) {
    const parsed = csvParse<CsvShotRow>(csv, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_"),
    });
    if (parsed.errors.length) {
      throw new Error(
        `CSV parse errors: ${parsed.errors
          .slice(0, 3)
          .map((e) => e.message)
          .join("; ")}`,
      );
    }
    const rows = parsed.data.filter((r) => Object.values(r).some((v) => v));
    if (!rows.length) throw new NotFoundException("CSV had no usable rows");

    const scenes = await this.prisma.scene.findMany({
      where: { projectId },
      select: { id: true, sceneNumber: true, orderIndex: true },
    });
    const sceneByNumber = new Map(scenes.map((s) => [s.sceneNumber, s]));

    let imported = 0;
    let skipped = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const sceneNumber = pick(r, ["scene", "scene_number", "scenenumber"]);
      const shotNumber =
        pick(r, ["shot", "shot_number", "shotnumber"]) || String(i + 1);
      const description =
        pick(r, ["description", "desc"]) ||
        pick(r, ["action"]) ||
        `Shot ${shotNumber}`;
      const scene = sceneNumber ? sceneByNumber.get(sceneNumber) : undefined;
      if (!scene) {
        skipped++;
        continue;
      }

      const data = {
        projectId,
        sceneId: scene.id,
        shotNumber,
        orderIndex: i,
        type: mapEnum(
          pick(r, ["type", "shot_type", "shottype"]),
          SHOT_TYPE_ALIASES,
        ) as ShotType,
        angle: mapEnum(
          pick(r, ["angle", "camera_angle", "cameraangle"]),
          CAMERA_ANGLE_ALIASES,
        ) as CameraAngle,
        movement: mapEnum(
          pick(r, ["movement", "camera_movement", "cameramovement"]),
          CAMERA_MOVEMENT_ALIASES,
        ) as CameraMovement,
        lensMM: toFloat(pick(r, ["lens", "lens_mm", "lensmm"])),
        description,
        action: pick(r, ["action"]),
        durationSec: toFloat(pick(r, ["duration", "durationsec"])),
        notes: pick(r, ["notes"]),
      };

      await this.prisma.shot.upsert({
        where: { sceneId_shotNumber: { sceneId: scene.id, shotNumber } },
        create: data,
        update: data,
      });
      imported++;
    }

    return { imported, skipped, totalRows: rows.length };
  }
}

function pick(row: any, keys: string[]): string | undefined {
  for (const k of keys) {
    if (row[k]) return String(row[k]).trim();
  }
  return undefined;
}

function toFloat(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const n = parseFloat(v);
  return isFinite(n) ? n : undefined;
}

function mapEnum(
  value: string | undefined,
  aliases: Record<string, string>,
): string {
  if (!value) return Object.values(aliases)[0];
  const k = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
  return aliases[k] ?? aliases[""] ?? Object.values(aliases)[0];
}

const SHOT_TYPE_ALIASES: Record<string, string> = {
  ews: "EXTREME_WIDE",
  extremewide: "EXTREME_WIDE",
  ws: "WIDE",
  wide: "WIDE",
  fs: "FULL",
  full: "FULL",
  mws: "MEDIUM_WIDE",
  mediumwide: "MEDIUM_WIDE",
  ms: "MEDIUM",
  medium: "MEDIUM",
  mcu: "MEDIUM_CLOSE",
  mediumclose: "MEDIUM_CLOSE",
  cu: "CLOSE_UP",
  closeup: "CLOSE_UP",
  ecu: "EXTREME_CLOSE_UP",
  extremecloseup: "EXTREME_CLOSE_UP",
  pov: "POV",
  ots: "OVER_THE_SHOULDER",
  overtheshoulder: "OVER_THE_SHOULDER",
  twoshot: "TWO_SHOT",
  group: "GROUP",
  insert: "INSERT",
  cutaway: "CUTAWAY",
  aerial: "AERIAL",
  "": "MEDIUM",
};

const CAMERA_ANGLE_ALIASES: Record<string, string> = {
  eye: "EYE_LEVEL",
  eyelevel: "EYE_LEVEL",
  high: "HIGH_ANGLE",
  highangle: "HIGH_ANGLE",
  low: "LOW_ANGLE",
  lowangle: "LOW_ANGLE",
  dutch: "DUTCH",
  birdseye: "BIRDS_EYE",
  wormseye: "WORMS_EYE",
  overhead: "OVER_HEAD",
  under: "UNDER",
  "": "EYE_LEVEL",
};

const CAMERA_MOVEMENT_ALIASES: Record<string, string> = {
  static: "STATIC",
  locked: "STATIC",
  pan: "PAN",
  tilt: "TILT",
  dolly: "DOLLY",
  truck: "TRUCK",
  pedestal: "PEDESTAL",
  crane: "CRANE",
  handheld: "HANDHELD",
  steadicam: "STEADICAM",
  gimbal: "GIMBAL",
  zoom: "ZOOM",
  arc: "ARC",
  whippan: "WHIP_PAN",
  "": "STATIC",
};
// touch
