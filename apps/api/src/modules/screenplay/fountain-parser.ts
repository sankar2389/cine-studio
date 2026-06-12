import { SceneIntExt, SceneTimeOfDay } from "@prisma/client";

export interface ParsedScene {
  sceneNumber?: string;
  heading: string;
  intExt: SceneIntExt;
  locationLabel: string;
  timeOfDay: SceneTimeOfDay;
  content: string;
}

const TIME_OF_DAY_MAP: Record<string, SceneTimeOfDay> = {
  DAY: "DAY",
  NIGHT: "NIGHT",
  DAWN: "DAWN",
  DUSK: "DUSK",
  MORNING: "MORNING",
  AFTERNOON: "AFTERNOON",
  EVENING: "EVENING",
  CONTINUOUS: "CONTINUOUS",
  LATER: "LATER",
  NIGHTTIME: "NIGHT",
  DAYTIME: "DAY",
  PREDAWN: "DAWN",
  "MOMENTS LATER": "LATER",
  "SAME TIME": "CONTINUOUS",
};

/**
 * Slugline matcher — handles Final Draft / WriterDuet / StudioBinder PDF exports.
 *
 * Three common shapes (location may be absent — StudioBinder PDFs in particular
 * emit just "1 INT. 1" with the actual location in the description paragraph below):
 *
 *   "1   INT. CAFÉ - DAY                                              1."
 *   "12A INT/EXT. CAR - CONTINUOUS                                  12A."
 *   "5   INT.                                                          5"   ← StudioBinder
 */
const SLUGLINE_RE = new RegExp(
  "^" +
    "(?:(\\d+[A-Z]?)[\\.\\)]?\\s+)?" + // optional leading scene number
    "(INT\\.?\\/EXT\\.?|EXT\\.?\\/INT\\.?|INT\\.?\\/\\s*EXT\\.?|I\\/E\\.?|INT\\.?|EXT\\.?)" +
    "(?:" + // EVERYTHING AFTER PREFIX OPTIONAL
    "\\s+(.+?)" + //   location (lazy)
    "(?:\\s*[-—–.,]\\s+([A-Z][A-Z \\-/]*?))?" + //   optional separator + time of day
    ")?" +
    "\\s*(?:\\d+[A-Z]?\\.?)?" + // optional trailing scene number
    "\\s*$",
  "i",
);

/** Detect lines of the form `N <fragment> N` where fragment is a partial INT/EXT — caused by PDF column collapse. */
const FRAGMENT_RE = /^(\d+[A-Z]?)\s+([A-Z\/]{1,4}\.?)\s*$/i;

/**
 * Fountain / plain-text / extracted-PDF parser sufficient for scene splitting.
 */
export function parseFountain(text: string): ParsedScene[] {
  // Pre-pass: stitch back together sluglines that PDF text extraction split across
  // two lines (e.g. "1 E 1\n1 XT. 1" → "1 EXT. 1"). Happens when the slugline is
  // typeset at column boundaries.
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i].replace(/\s+\d+[A-Z]?\.?\s*$/i, "").trimEnd();
    const next =
      i + 1 < rawLines.length
        ? rawLines[i + 1].replace(/\s+\d+[A-Z]?\.?\s*$/i, "").trimEnd()
        : "";
    const a = cur.match(FRAGMENT_RE);
    const b = next.trim().match(FRAGMENT_RE);
    if (a && b && a[1] === b[1]) {
      // Same scene number, both fragments — merge into one canonical slugline.
      const merged = `${a[1]} ${a[2].replace(/\.$/, "")}${b[2]}`;
      lines.push(merged);
      i++; // skip the next line we just merged
      continue;
    }
    lines.push(rawLines[i]);
  }

  const scenes: ParsedScene[] = [];
  let current: ParsedScene | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (current) {
      current.content = buffer.join("\n").trim();
      // If slugline had no location, try to extract from the first content line.
      // StudioBinder-style screenplays put the location in the description paragraph.
      if (!current.locationLabel) inferFromContent(current);
      // Final fallback — be explicit about WHAT is unspecified.
      if (!current.locationLabel) current.locationLabel = "(LOCATION TBD)";
      scenes.push(current);
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current) buffer.push("");
      continue;
    }

    const m = matchSlugline(line);
    if (m) {
      flush();
      const { sceneNumber, prefix, location, timeOfDay } = m;
      const cleanPrefix = prefix
        .toUpperCase()
        .replace(/\./g, "")
        .replace(/\s+/g, "");
      const intExt: SceneIntExt =
        cleanPrefix.includes("INT") && cleanPrefix.includes("EXT")
          ? "INT_EXT"
          : cleanPrefix.startsWith("EXT")
            ? "EXT"
            : cleanPrefix === "IE" || cleanPrefix === "I/E"
              ? "INT_EXT"
              : "INT";
      current = {
        sceneNumber,
        heading: line,
        intExt,
        // Left empty here on purpose — inferFromContent in flush() will try to
        // pull a location from the first description line, then fall back to a
        // clear "(LOCATION TBD)" so the user knows WHAT is missing.
        locationLabel: location.toUpperCase(),
        timeOfDay,
        content: "",
      };
    } else {
      buffer.push(rawLine);
    }
  }
  flush();
  return scenes;
}

interface SluglineMatch {
  sceneNumber?: string;
  prefix: string;
  location: string;
  timeOfDay: SceneTimeOfDay;
}

function matchSlugline(line: string): SluglineMatch | null {
  // Strip trailing scene number ("...1.", "...12A.")
  const stripped = line.replace(/\s+\d+[A-Z]?\.?\s*$/i, "");
  const m = stripped.match(SLUGLINE_RE);
  if (!m) return null;

  const sceneNumber = m[1] || undefined;
  const prefix = m[2];
  let location = (m[3] || "").trim();
  let timeRaw = (m[4] || "").trim();

  // Space-only TOD separator: "INT. CAFÉ DAY" → split if trailing word is a known TOD
  if (location && !timeRaw) {
    const split = location.match(/^(.+?)\s+([A-Z][A-Z \-/]*)$/);
    if (split && isKnownTimeOfDay(split[2])) {
      location = split[1].trim();
      timeRaw = split[2].trim();
    }
  }

  const todKey = timeRaw.toUpperCase().replace(/[.-]/g, "").replace(/\s+/g, "");
  let timeOfDay =
    TIME_OF_DAY_MAP[todKey] ||
    TIME_OF_DAY_MAP[timeRaw.toUpperCase()] ||
    "UNSPECIFIED";
  if (timeOfDay === "UNSPECIFIED" && timeRaw) {
    const firstWord = timeRaw.toUpperCase().split(/\s+/)[0];
    timeOfDay = TIME_OF_DAY_MAP[firstWord] || "UNSPECIFIED";
  }

  return { sceneNumber, prefix, location, timeOfDay };
}

function isKnownTimeOfDay(s: string): boolean {
  const k = s.toUpperCase().trim();
  if (TIME_OF_DAY_MAP[k]) return true;
  const firstWord = k.split(/\s+/)[0];
  return !!TIME_OF_DAY_MAP[firstWord];
}

/**
 * Try to extract a location (and time of day) from the scene's first description
 * line when the slugline didn't carry them. Common in StudioBinder PDFs which
 * emit bare "INT./EXT." sluglines and put the real location in the body, like:
 *
 *   EXT.
 *   Evening - Rush & busy street, young vinoth goes to a petti shop...
 *
 *   → timeOfDay: EVENING
 *   → locationLabel: RUSH & BUSY STREET
 *
 * Conservative — only sets a label if a reasonable noun phrase is detected,
 * otherwise leaves it blank so the caller can show "(LOCATION TBD)".
 */
function inferFromContent(scene: ParsedScene): void {
  const firstLine = scene.content
    .split("\n")
    .find((l) => l.trim())
    ?.trim();
  if (!firstLine) return;

  // Split on common separators — `\s*` (not `\s+`) so a trailing "." closes the
  // first part even when the next sentence starts on the next line.
  const parts = firstLine
    .split(/\s*[.,\-–—]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return;

  let idx = 0;

  // First part might be a time of day ("Evening - busy street")
  if (scene.timeOfDay === "UNSPECIFIED") {
    const todUpper = parts[0].toUpperCase();
    const tod = TIME_OF_DAY_MAP[todUpper];
    if (tod) {
      scene.timeOfDay = tod;
      idx = 1;
    }
  }

  // Next part is the location candidate
  const candidate = parts[idx];
  if (!candidate) return;
  if (isProperLocationCandidate(candidate)) {
    scene.locationLabel = candidate.toUpperCase();
  }
}

/** Short noun phrase starting with a capital letter, no action verbs. */
function isProperLocationCandidate(s: string): boolean {
  if (s.length < 3 || s.length > 50) return false;
  // Tight word cap — real location labels are 1–5 words ("HOSTEL ROOM", "AARAPALAYAM BUS STAND")
  if (s.split(/\s+/).length > 5) return false;
  // Must start with an uppercase letter (proper noun or capitalized common noun)
  if (!/^[A-Z]/.test(s)) return false;
  // Reject all-caps (those are character cues or section markers, not locations)
  if (s === s.toUpperCase() && s.length > 4) return false;
  // Reject sentences that start with an action verb / conjunction / pronoun-led action
  const STOP_PREFIXES =
    /^(Showing|Show|Reveal|Enter|Exit|Cut|Begin|Start|End|While|After|Before|As\s|Everyone|Everybody|They |He |She |It )/;
  if (STOP_PREFIXES.test(s)) return false;
  return true;
}
