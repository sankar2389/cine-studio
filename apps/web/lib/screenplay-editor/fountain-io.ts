/**
 * Fountain ↔ Lexical state conversion.
 *
 * Fountain is the de facto plain-text format for screenplays. Our editor stores
 * its content as Fountain text in Screenplay.rawText so it round-trips with the
 * import/export pipeline.
 */
import { EditorState, LexicalEditor, $getRoot, $createTextNode } from "lexical";
import { $createParagraphNode } from "lexical";
import { nodeForType } from "./nodes";
import type { ScreenplayElementType } from "./types";

const SLUGLINE_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)(\s|$)/i;
const TRANSITION_RE =
  /^(.+?(TO:|FADE IN:|FADE OUT\.|CUT TO:|SMASH CUT:|MATCH CUT:|DISSOLVE TO:))\s*$/;
const PARENTHETICAL_RE = /^\s*\(.+\)\s*$/;

/**
 * Parse a Fountain document into a sequence of {type, text} elements.
 * State machine: we know we're in DIALOGUE if the previous non-blank line was
 * a CHARACTER cue or DIALOGUE. Otherwise default is ACTION.
 */
export function parseFountain(
  text: string,
): Array<{ type: ScreenplayElementType; text: string }> {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: Array<{ type: ScreenplayElementType; text: string }> = [];
  let inDialogueBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) {
      inDialogueBlock = false;
      continue;
    }

    // Scene heading
    if (
      SLUGLINE_RE.test(line) ||
      /^\d+\s+(INT\.?|EXT\.?|INT\.?\/EXT\.?|I\/E)\b/i.test(line)
    ) {
      out.push({ type: "scene-heading", text: line });
      inDialogueBlock = false;
      continue;
    }

    // Transition (forced or auto-detected)
    if (line.startsWith(">")) {
      out.push({
        type: "transition",
        text: line.replace(/^>\s*/, "").replace(/<\s*$/, ""),
      });
      inDialogueBlock = false;
      continue;
    }
    if (TRANSITION_RE.test(line)) {
      out.push({ type: "transition", text: line });
      inDialogueBlock = false;
      continue;
    }

    // Parenthetical inside a dialogue block
    if (inDialogueBlock && PARENTHETICAL_RE.test(line)) {
      out.push({
        type: "parenthetical",
        text: line.replace(/^\s*\(/, "(").replace(/\)\s*$/, ")"),
      });
      continue;
    }

    // Character cue: ALL-CAPS, not a slugline, optional (V.O.) / (CONT'D)
    if (
      line === line.toUpperCase() &&
      /[A-Z]/.test(line) &&
      line.length <= 40 &&
      !SLUGLINE_RE.test(line) &&
      !line.startsWith("@")
    ) {
      out.push({ type: "character", text: line });
      inDialogueBlock = true;
      continue;
    }
    // Force-character with @
    if (line.startsWith("@")) {
      out.push({ type: "character", text: line.slice(1).trim() });
      inDialogueBlock = true;
      continue;
    }

    // Dialogue (if we just had a character cue)
    if (inDialogueBlock) {
      out.push({ type: "dialogue", text: line });
      continue;
    }

    // Default — action
    out.push({ type: "action", text: line });
    inDialogueBlock = false;
  }

  return out;
}

/**
 * Convert Fountain text → Lexical EditorState (used when opening the editor).
 * Returns a function suitable for the `editorState` initial config option.
 */
export function fountainToEditorState(text: string) {
  return () => {
    const root = $getRoot();
    root.clear();
    const elements = parseFountain(text);
    if (!elements.length) {
      root.append($createParagraphNode());
      return;
    }
    for (const el of elements) {
      const Klass = nodeForType(el.type) as any;
      const node = new Klass();
      if (el.text) node.append($createTextNode(el.text));
      root.append(node);
    }
  };
}

/**
 * Serialize an EditorState back into Fountain text. The roundtrip preserves
 * element types via stable formatting conventions:
 *   - Sluglines on their own line, uppercased
 *   - Character cues uppercase, on their own line
 *   - Dialogue immediately follows
 *   - Parentheticals wrapped in ()
 *   - Transitions on their own line, uppercase
 *   - Blank line between blocks
 */
export function editorStateToFountain(state: EditorState): string {
  let text = "";
  state.read(() => {
    const root = $getRoot();
    const children = root.getChildren();
    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      const content = node.getTextContent();
      const type = node.getType() as ScreenplayElementType;

      if (!content.trim()) {
        // Empty paragraph — emit a blank line, but collapse consecutive blanks
        if (!text.endsWith("\n\n")) text += "\n";
        continue;
      }

      switch (type) {
        case "scene-heading":
          if (text && !text.endsWith("\n\n")) text += "\n";
          text += content.toUpperCase() + "\n\n";
          break;
        case "character":
          if (text && !text.endsWith("\n\n")) text += "\n";
          text += content.toUpperCase() + "\n";
          break;
        case "dialogue":
          text += content + "\n";
          break;
        case "parenthetical": {
          const wrapped = content.trim().startsWith("(")
            ? content.trim()
            : `(${content.trim()})`;
          text += wrapped + "\n";
          break;
        }
        case "transition":
          if (text && !text.endsWith("\n\n")) text += "\n";
          text += content.toUpperCase() + "\n\n";
          break;
        case "action":
        default:
          if (text && !text.endsWith("\n\n")) text += "\n";
          text += content + "\n";
          break;
      }
    }
  });
  return text.replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
