"use client";

import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, screenplays } from "../../../../../../lib/api";
import { useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Trash2, Eye, X, Loader2, Pencil } from "lucide-react";
import { ScreenplayUpload } from "../../../../../../components/screenplay-upload";

export default function ScreenplaysPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["screenplays", project?.id],
    queryFn: () => screenplays.list(project.id),
    enabled: !!project?.id,
  });

  const [text, setText] = useState("");
  const [title, setTitle] = useState("Untitled");
  const [peekId, setPeekId] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      screenplays.create(project.id, {
        title,
        rawText: text,
        format: "PLAIN_TEXT",
      }),
    onSuccess: () => {
      toast.success("Screenplay parsed");
      qc.invalidateQueries({ queryKey: ["screenplays", project?.id] });
      qc.invalidateQueries({ queryKey: ["scenes", project?.id] });
      setText("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => screenplays.remove(project.id, id),
    onSuccess: () => {
      toast.success("Screenplay deleted");
      qc.invalidateQueries({ queryKey: ["screenplays", project?.id] });
      qc.invalidateQueries({ queryKey: ["scenes", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold mb-1">Screenplays</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Import from StudioBinder / Final Draft / Highland / Celtx, or paste text
        directly. Scene headings (INT./EXT.) are auto-detected.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div>
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
            Import a file
          </div>
          {project?.id && (
            <ScreenplayUpload
              projectId={project.id}
              onImported={() => {
                qc.invalidateQueries({ queryKey: ["screenplays", project.id] });
                qc.invalidateQueries({ queryKey: ["scenes", project.id] });
              }}
            />
          )}
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
            Or paste text
          </div>
          <div className="border rounded-lg p-3 bg-card">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full mb-2 px-2 py-1 rounded-md border bg-background text-sm"
              placeholder="Title"
            />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={`INT. COFFEE SHOP - DAY\n\nA quiet corner. ANA, 28, types.`}
              className="w-full px-2 py-1 rounded-md border bg-background font-mono text-xs resize-y"
            />
            <button
              disabled={!text.trim() || create.isPending}
              onClick={() => create.mutate()}
              className="mt-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              {create.isPending ? "Parsing…" : "Save & parse"}
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
          Imported screenplays
        </div>
        {list?.map((s: any) => (
          <div
            key={s.id}
            className="border rounded-lg p-3 bg-card flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="font-medium truncate">{s.title}</div>
              <div className="text-xs text-muted-foreground">
                {s._count?.scenes ?? 0} scenes · {s.format}{" "}
                {s.pageCount ? `· ${s.pageCount} pages` : ""}
              </div>
            </div>
            <div className="text-xs text-muted-foreground hidden sm:block">
              {new Date(s.updatedAt).toLocaleString()}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Link
                href={`/projects/${slug}/write/screenplays/${s.id}/edit`}
                title="Open in WYSIWYG editor"
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
              >
                <Pencil className="w-3 h-3" /> Edit
              </Link>
              <button
                onClick={() => setPeekId(s.id)}
                title="Inspect parsed text"
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
              >
                <Eye className="w-3 h-3" /> Peek
              </button>
              <button
                onClick={() => {
                  if (
                    confirm(
                      `Delete "${s.title}"? Its ${s._count?.scenes ?? 0} scenes will be removed (shots/storyboards stay).`,
                    )
                  ) {
                    remove.mutate(s.id);
                  }
                }}
                disabled={remove.isPending}
                title="Delete screenplay"
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
        {(!list || list.length === 0) && (
          <div className="text-sm text-muted-foreground border-dashed border rounded-lg p-6 text-center">
            No screenplays yet. Drop a PDF/FDX above to get started.
          </div>
        )}
      </div>

      {peekId && project?.id && (
        <PeekModal
          projectId={project.id}
          id={peekId}
          onClose={() => setPeekId(null)}
        />
      )}
    </div>
  );
}

function PeekModal({
  projectId,
  id,
  onClose,
}: {
  projectId: string;
  id: string;
  onClose: () => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["screenplay", projectId, id],
    queryFn: () => screenplays.get(projectId, id),
  });
  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-card border rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground">Parsed text</div>
            <div className="font-medium">{data?.title ?? "…"}</div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : (
            <>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
                {data?.scenes?.length ?? 0} scenes detected · {data?.format}
                {data?.pageCount ? ` · ${data.pageCount} pages` : ""}
              </div>
              {data?.scenes?.length > 0 && (
                <div className="mb-4">
                  <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
                    Scenes
                  </div>
                  <ul className="text-xs space-y-0.5">
                    {data.scenes.map((sc: any) => (
                      <li key={sc.id} className="font-mono">
                        <span className="text-muted-foreground">
                          {sc.sceneNumber}.
                        </span>{" "}
                        <span
                          className={
                            sc.intExt === "INT"
                              ? "text-amber-800 dark:text-amber-300"
                              : sc.intExt === "EXT"
                                ? "text-sky-800 dark:text-sky-300"
                                : "text-violet-800 dark:text-violet-300"
                          }
                        >
                          {sc.intExt.replace("_", "/")}.
                        </span>{" "}
                        <span>{sc.locationLabel}</span>
                        {sc.timeOfDay !== "UNSPECIFIED" && (
                          <span className="text-muted-foreground">
                            {" "}
                            — {sc.timeOfDay}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
                Raw text (first 4000 chars)
              </div>
              <pre className="font-mono text-[11px] whitespace-pre-wrap text-foreground/80 bg-background border rounded p-3 max-h-96 overflow-auto">
                {data?.rawText?.slice(0, 4000) ?? ""}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
