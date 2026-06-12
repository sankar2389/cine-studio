"use client";

import { useEffect } from "react";
import { ParagraphNode } from "lexical";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { mergeRegister } from "@lexical/utils";
import { typeOfNode, replaceWithType } from "./nodes";

/**
 * Live auto-detection: as the user types, promote paragraphs to the right
 * element type when their text matches a known pattern.
 *
 *   "INT.", "EXT.", "INT/EXT", "I/E" at start  → SceneHeading
 *   "(...)" wrapping the whole line             → Parenthetical
 *   ALL CAPS at the start of an Action line     → Character cue
 *   "FADE OUT.", "CUT TO:" etc.                 → Transition
 */
const SLUG_RE =
  /^\s*(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\b/i;
const TRANS_RE =
  /^(FADE IN:|FADE OUT\.|CUT TO:|SMASH CUT:|MATCH CUT:|DISSOLVE TO:|.+\s+TO:)$/i;
const PARENS_RE = /^\(.+\)$/;

export function ScreenplayAutoDetectPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return mergeRegister(
      editor.registerNodeTransform(ParagraphNode, (node: ParagraphNode) => {
        const text = node.getTextContent().trim();
        if (!text) return;
        const current = typeOfNode(node);

        // Don't fight the user — only promote, never demote.
        if (current === "scene-heading" || current === "transition") return;

        if (SLUG_RE.test(text) && current !== "scene-heading") {
          replaceWithType(node, "scene-heading");
          return;
        }
        if (TRANS_RE.test(text) && current === "action") {
          replaceWithType(node, "transition");
          return;
        }
        if (PARENS_RE.test(text) && current === "action") {
          replaceWithType(node, "parenthetical");
          return;
        }
      }),
    );
  }, [editor]);

  return null;
}
