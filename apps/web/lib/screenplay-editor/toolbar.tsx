"use client";

import { useEffect, useState } from "react";
import {
  $getSelection,
  $isRangeSelection,
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
} from "lexical";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getNearestNodeOfType, mergeRegister } from "@lexical/utils";
import { ParagraphNode } from "lexical";
import { Undo, Redo, BookOpen } from "lucide-react";
import { typeOfNode, replaceWithType } from "./nodes";
import {
  ELEMENT_LABELS,
  ELEMENT_TYPES,
  type ScreenplayElementType,
} from "./types";
import { cn } from "../utils";

interface Props {
  saveStatus: "idle" | "saving" | "saved" | "error";
  paperMode: boolean;
  onPaperModeChange: (v: boolean) => void;
}

export function ScreenplayToolbar({
  saveStatus,
  paperMode,
  onPaperModeChange,
}: Props) {
  const [editor] = useLexicalComposerContext();
  const [currentType, setCurrentType] =
    useState<ScreenplayElementType>("action");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          const sel = $getSelection();
          if (!$isRangeSelection(sel)) return;
          const node = $getNearestNodeOfType(
            sel.anchor.getNode(),
            ParagraphNode,
          );
          if (node) setCurrentType(typeOfNode(node));
        });
      }),
      editor.registerCommand(
        CAN_UNDO_COMMAND,
        (v) => {
          setCanUndo(v);
          return false;
        },
        1,
      ),
      editor.registerCommand(
        CAN_REDO_COMMAND,
        (v) => {
          setCanRedo(v);
          return false;
        },
        1,
      ),
    );
  }, [editor]);

  const setType = (t: ScreenplayElementType) => {
    editor.update(() => {
      const sel = $getSelection();
      if (!$isRangeSelection(sel)) return;
      const node = $getNearestNodeOfType(sel.anchor.getNode(), ParagraphNode);
      if (node) replaceWithType(node, t);
    });
    editor.focus();
  };

  return (
    <div className="border-b px-3 py-1.5 flex items-center gap-2 shrink-0 bg-card">
      <div className="flex gap-1">
        <button
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-1 rounded hover:bg-accent disabled:opacity-30"
        >
          <Undo className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="p-1 rounded hover:bg-accent disabled:opacity-30"
        >
          <Redo className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-4 border-l mx-1" />

      <select
        value={currentType}
        // preventDefault on mousedown keeps the editor selection alive while the
        // native dropdown is open; otherwise focus moves to the <select> and
        // $getSelection() returns null inside setType, so the type change lands
        // on the wrong node (the last in the document).
        onMouseDown={(e) => e.preventDefault()}
        onChange={(e) => setType(e.target.value as ScreenplayElementType)}
        className="px-2 py-1 rounded border bg-background text-xs"
      >
        {ELEMENT_TYPES.map((t) => (
          <option key={t} value={t}>
            {ELEMENT_LABELS[t]}
          </option>
        ))}
      </select>

      <button
        onClick={() => onPaperModeChange(!paperMode)}
        title={
          paperMode
            ? "Switch off paper mode (sepia)"
            : "Paper mode — sepia parchment background for long reads"
        }
        className={cn(
          "inline-flex items-center gap-1 px-2 py-1 rounded border text-xs transition-colors",
          paperMode
            ? "bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200 dark:bg-amber-200 dark:border-amber-300"
            : "hover:bg-accent",
        )}
      >
        <BookOpen className="w-3 h-3" /> Paper
      </button>

      <span className="text-[10px] text-muted-foreground hidden md:inline">
        Tab: cycle · Enter: next · INT./EXT. auto-detects scene
      </span>

      <div className="ml-auto text-[11px] text-muted-foreground">
        {saveStatus === "idle" && "Ready"}
        {saveStatus === "saving" && (
          <span className="text-amber-700 dark:text-amber-400">Saving…</span>
        )}
        {saveStatus === "saved" && (
          <span className="text-emerald-700 dark:text-emerald-400">Saved</span>
        )}
        {saveStatus === "error" && (
          <span className="text-rose-700 dark:text-rose-400">Save failed</span>
        )}
      </div>
    </div>
  );
}
