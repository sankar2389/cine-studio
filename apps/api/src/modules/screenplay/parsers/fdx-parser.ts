import { XMLParser } from "fast-xml-parser";
import { SceneIntExt, SceneTimeOfDay } from "@prisma/client";
import { ParsedScene } from "../fountain-parser";

/**
 * Final Draft FDX is XML. Top-level shape:
 *
 *   <FinalDraft>
 *     <Content>
 *       <Paragraph Type="Scene Heading"><Text>INT. COFFEE SHOP - DAY</Text></Paragraph>
 *       <Paragraph Type="Action"><Text>A quiet corner. …</Text></Paragraph>
 *       <Paragraph Type="Character"><Text>ANA</Text></Paragraph>
 *       <Paragraph Type="Dialogue"><Text>Finally.</Text></Paragraph>
 *       ...
 *     </Content>
 *   </FinalDraft>
 *
 * StudioBinder, WriterDuet, Highland, Celtx all emit this shape (sometimes with
 * extra Paragraph types like "Transition", "Shot", "General"). We collect every
 * paragraph in order and flush on each "Scene Heading".
 *
 * Inline runs (<Text> can be a string or an array with formatting children) —
 * we flatten by reading `#text` when present and joining children.
 */
export function parseFDX(xml: string): ParsedScene[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    textNodeName: "#text",
    isArray: (name) => name === "Paragraph" || name === "Text",
  });

  let doc: any;
  try {
    doc = parser.parse(xml);
  } catch (e: any) {
    throw new Error(`Invalid FDX (XML parse): ${e.message}`);
  }

  const paragraphs =
    doc?.FinalDraft?.Content?.Paragraph ?? doc?.FinalDraft?.Content ?? [];
  if (!Array.isArray(paragraphs)) {
    throw new Error("FDX has no <Paragraph> elements under <Content>");
  }

  const scenes: ParsedScene[] = [];
  let current: ParsedScene | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (current) {
      current.content = buffer.join("\n").trim();
      scenes.push(current);
    }
    buffer = [];
  };

  for (const p of paragraphs) {
    const type = p["@_Type"] || "";
    const text = extractText(p.Text);
    if (!text) continue;

    if (type === "Scene Heading") {
      flush();
      current = headingToScene(text);
      continue;
    }

    if (type === "Character") {
      buffer.push(text);
    } else if (type === "Dialogue" || type === "Parenthetical") {
      buffer.push(`    ${text}`); // indented to read like a screenplay
    } else if (
      type === "Action" ||
      type === "General" ||
      type === "Shot" ||
      type === "Transition"
    ) {
      buffer.push(text);
    } else {
      buffer.push(text);
    }
  }
  flush();
  return scenes;
}

function extractText(node: any): string {
  if (node === undefined || node === null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (typeof node === "object") {
    if ("#text" in node) return String(node["#text"]);
    // Inline formatting runs: concatenate all child string values
    return Object.values(node)
      .filter((v) => typeof v === "string")
      .join("");
  }
  return String(node);
}

const TIME_OF_DAY: Record<string, SceneTimeOfDay> = {
  DAY: "DAY",
  NIGHT: "NIGHT",
  DAWN: "DAWN",
  DUSK: "DUSK",
  MORNING: "MORNING",
  AFTERNOON: "AFTERNOON",
  EVENING: "EVENING",
  CONTINUOUS: "CONTINUOUS",
  LATER: "LATER",
};

const HEADING_RE =
  /^\s*(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E|INT\.?|EXT\.?)\s+(.+?)(?:\s+[-—–]\s+(.+))?\s*$/i;

function headingToScene(heading: string): ParsedScene {
  const m = heading.match(HEADING_RE);
  if (!m) {
    return {
      heading,
      intExt: "INT" as SceneIntExt,
      locationLabel: heading.toUpperCase(),
      timeOfDay: "UNSPECIFIED" as SceneTimeOfDay,
      content: "",
    };
  }
  const prefix = m[1].toUpperCase().replace(/\./g, "");
  const intExt: SceneIntExt =
    prefix.includes("INT") && prefix.includes("EXT")
      ? "INT_EXT"
      : prefix.startsWith("EXT")
        ? "EXT"
        : "INT";
  const timeOfDay =
    TIME_OF_DAY[(m[3] || "").toUpperCase().trim()] ?? "UNSPECIFIED";
  return {
    heading,
    intExt,
    locationLabel: (m[2] || "").trim().toUpperCase(),
    timeOfDay,
    content: "",
  };
}
