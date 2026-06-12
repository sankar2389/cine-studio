"use client";

import { useEffect } from "react";
import {
  $getSelection,
  $isRangeSelection,
  KEY_TAB_COMMAND,
  KEY_ENTER_COMMAND,
  COMMAND_PRIORITY_HIGH,
  $createParagraphNode,
} from "lexical";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getNearestNodeOfType, mergeRegister } from "@lexical/utils";
import { ParagraphNode } from "lexical";
import {
  NEXT_AFTER_ENTER,
  NEXT_ON_TAB,
  type ScreenplayElementType,
} from "./types";
import { typeOfNode, replaceWithType, nodeForType } from "./nodes";

/**
 * Custom keyboard handling for the screenplay editor.
 *
 *   Tab        — cycle the current line's element type (Action → Character → …)
 *   Shift+Tab  — reverse cycle
 *   Enter      — context-aware next element type
 *                  After Scene Heading → Action
 *                  After Character     → Dialogue
 *                  After Dialogue      → Action
 *                  After Parenthetical → Dialogue
 *                  After Transition    → Scene Heading
 */
export function ScreenplayKeyboardPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return mergeRegister(
      // Tab — change current line type
      editor.registerCommand(
        KEY_TAB_COMMAND,
        (event) => {
          event?.preventDefault();
          const shift = (event as KeyboardEvent | null)?.shiftKey;
          editor.update(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection)) return;
            const anchor = selection.anchor.getNode();
            const paragraph = $getNearestNodeOfType(anchor, ParagraphNode);
            if (!paragraph) return;
            const current = typeOfNode(paragraph);
            const next = shift ? reverseCycle(current) : NEXT_ON_TAB[current];
            replaceWithType(paragraph, next);
          });
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),

      // Enter — create the contextually-correct next paragraph type
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          if (event?.shiftKey) return false; // soft break — let default handle
          editor.update(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection)) return;
            const anchor = selection.anchor.getNode();
            const paragraph = $getNearestNodeOfType(anchor, ParagraphNode);
            if (!paragraph) return;

            const current = typeOfNode(paragraph);
            // Empty character cue + Enter → demote back to action (Final Draft behavior)
            if (current === "character" && !paragraph.getTextContent().trim()) {
              replaceWithType(paragraph, "action");
              return;
            }
            const nextType = NEXT_AFTER_ENTER[current];
            const Klass = nodeForType(nextType) as any;
            const newPara = new Klass();
            paragraph.insertAfter(newPara);
            newPara.selectEnd();
          });
          event?.preventDefault();
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
    );
  }, [editor]);

  return null;
}

const REVERSE_CYCLE: Record<ScreenplayElementType, ScreenplayElementType> = {
  action: "scene-heading",
  character: "action",
  dialogue: "parenthetical",
  parenthetical: "dialogue",
  transition: "character",
  "scene-heading": "transition",
};

function reverseCycle(t: ScreenplayElementType): ScreenplayElementType {
  return REVERSE_CYCLE[t];
}
