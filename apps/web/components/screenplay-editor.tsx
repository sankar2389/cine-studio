"use client";

import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getRoot, EditorState } from "lexical";
import { SCREENPLAY_NODES } from "../lib/screenplay-editor/nodes";
import { ScreenplayKeyboardPlugin } from "../lib/screenplay-editor/keyboard-plugin";
import { ScreenplayAutoDetectPlugin } from "../lib/screenplay-editor/autodetect-plugin";
import { ScreenplayToolbar } from "../lib/screenplay-editor/toolbar";
import {
  editorStateToFountain,
  fountainToEditorState,
} from "../lib/screenplay-editor/fountain-io";
import { typeOfNode } from "../lib/screenplay-editor/nodes";

interface Props {
  initialText: string;
  onSave: (fountainText: string) => Promise<void>;
  /** Debounce delay before save fires (ms). */
  saveDelay?: number;
}

/**
 * Full WYSIWYG screenplay editor.
 *
 *   - Six element types with Tab cycling
 *   - Live auto-detect for sluglines / transitions / parentheticals
 *   - Fountain round-trip (initial state from text, save back as text)
 *   - Debounced autosave
 *   - Scene navigator at the right edge
 */
export function ScreenplayEditor({
  initialText,
  onSave,
  saveDelay = 1500,
}: Props) {
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [paperMode, setPaperMode] = useState(false);

  // Persist paper-mode preference across reloads.
  useEffect(() => {
    const v =
      typeof window !== "undefined" &&
      window.localStorage.getItem("cs.editorPaperMode");
    if (v === "1") setPaperMode(true);
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined")
      window.localStorage.setItem("cs.editorPaperMode", paperMode ? "1" : "0");
  }, [paperMode]);

  const initialConfig = useMemo(
    () => ({
      namespace: "screenplay-editor",
      nodes: SCREENPLAY_NODES,
      editorState: fountainToEditorState(initialText || ""),
      theme: {
        paragraph: "sp-line sp-action",
      },
      onError(err: Error) {
        console.error("Lexical error", err);
      },
    }),
    [initialText],
  );

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="flex flex-col h-full">
        <ScreenplayToolbar
          saveStatus={saveStatus}
          paperMode={paperMode}
          onPaperModeChange={setPaperMode}
        />
        <div className="flex flex-1 min-h-0">
          {/* Paper mode is scoped to the canvas only — toolbar + scenes nav stay in app theme. */}
          <div
            className={`flex-1 overflow-y-auto relative screenplay-editor ${paperMode ? "sepia bg-background" : ""}`}
          >
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  className="outline-none min-h-full px-12 py-8 max-w-3xl mx-auto font-mono text-[14px] leading-relaxed"
                  aria-label="Screenplay editor"
                />
              }
              placeholder={
                <div className="absolute top-8 left-12 text-muted-foreground/60 pointer-events-none font-mono text-[14px]">
                  Start typing. <code>INT.</code> or <code>EXT.</code>{" "}
                  auto-detects a scene heading.
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <ScreenplayKeyboardPlugin />
            <ScreenplayAutoDetectPlugin />
            <AutosavePlugin
              saveDelay={saveDelay}
              onSave={onSave}
              setSaveStatus={setSaveStatus}
            />
          </div>
          <SceneNavigator />
        </div>
      </div>
    </LexicalComposer>
  );
}

function AutosavePlugin({
  saveDelay,
  onSave,
  setSaveStatus,
}: {
  saveDelay: number;
  onSave: Props["onSave"];
  setSaveStatus: (s: any) => void;
}) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstChangeRef = useRef(true);

  const handleChange = useCallback(
    (state: EditorState) => {
      // Skip the very first change event fired immediately after mount.
      if (firstChangeRef.current) {
        firstChangeRef.current = false;
        return;
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      setSaveStatus("idle");
      timerRef.current = setTimeout(async () => {
        setSaveStatus("saving");
        try {
          const text = editorStateToFountain(state);
          await onSave(text);
          setSaveStatus("saved");
        } catch (e) {
          console.error(e);
          setSaveStatus("error");
        }
      }, saveDelay);
    },
    [saveDelay, onSave, setSaveStatus],
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  return <OnChangePlugin onChange={handleChange} />;
}

/** Scene navigator — sidebar listing all SceneHeadings. Click jumps to it. */
function SceneNavigator() {
  const [editor] = useLexicalComposerContext();
  const [sluglines, setSluglines] = useState<
    Array<{ key: string; text: string }>
  >([]);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const out: Array<{ key: string; text: string }> = [];
        const root = $getRoot();
        root.getChildren().forEach((node) => {
          if (typeOfNode(node) === "scene-heading") {
            out.push({
              key: node.getKey(),
              text: node.getTextContent() || "(scene heading)",
            });
          }
        });
        setSluglines(out);
      });
    });
  }, [editor]);

  const jumpTo = (key: string) => {
    editor.update(() => {
      const node = editor.getEditorState()._nodeMap.get(key) as any;
      if (node && typeof node.selectStart === "function") {
        node.selectStart();
      }
    });
    editor.focus();
    // Best-effort scrollIntoView on the rendered node
    const dom = editor.getElementByKey(key);
    if (dom) dom.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <aside className="w-56 shrink-0 border-l bg-card overflow-y-auto hidden lg:block">
      <div className="px-3 py-2 border-b text-[11px] uppercase tracking-wider text-muted-foreground">
        Scenes ({sluglines.length})
      </div>
      <div className="p-1.5">
        {sluglines.map((s, i) => (
          <button
            key={s.key}
            onClick={() => jumpTo(s.key)}
            className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-accent/50 transition-colors"
          >
            <div className="text-muted-foreground text-[10px]">#{i + 1}</div>
            <div className="truncate font-medium">{s.text}</div>
          </button>
        ))}
        {sluglines.length === 0 && (
          <div className="px-2 py-3 text-xs text-muted-foreground text-center">
            No scenes yet. Type <code>INT.</code> to start one.
          </div>
        )}
      </div>
    </aside>
  );
}
