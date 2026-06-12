"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, nleExport } from "../../../../../../lib/api";
import { Download, FileText, Film, Layers } from "lucide-react";
import { toast } from "sonner";

const FORMATS = [
  {
    key: "FCPXML",
    label: "Final Cut Pro X / Premiere / Resolve",
    desc: "FCPXML 1.10 — opens in FCPX, DaVinci Resolve, Premiere via import",
    icon: Film,
  },
  {
    key: "CAPCUT_JSON",
    label: "CapCut / Jianying",
    desc: "Best-effort CapCut draft JSON — may need re-linking on import",
    icon: Layers,
  },
  {
    key: "EDL",
    label: "EDL (universal fallback)",
    desc: "CMX 3600 — cuts-only edit decision list",
    icon: FileText,
  },
] as const;

export default function ExportPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["exports", project?.id],
    queryFn: () => nleExport.list(project.id),
    enabled: !!project?.id,
  });

  const create = useMutation({
    mutationFn: (format: "FCPXML" | "CAPCUT_JSON" | "EDL") =>
      nleExport.create(project.id, format),
    onSuccess: (res) => {
      toast.success("Export ready");
      qc.invalidateQueries({ queryKey: ["exports", project?.id] });
      if (res.downloadUrl || res.fileUrl) {
        window.open(res.downloadUrl || res.fileUrl, "_blank");
      }
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Download className="w-5 h-5" /> Export to NLE
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Emit an editable timeline (video clips + audio) so you can finish the
        cut in your tool of choice.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
        {FORMATS.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.key}
              disabled={create.isPending}
              onClick={() => create.mutate(f.key)}
              className="border rounded-lg bg-card p-4 text-left hover:bg-accent/30 transition-colors disabled:opacity-50"
            >
              <Icon className="w-5 h-5 text-primary mb-2" />
              <div className="font-medium">{f.label}</div>
              <div className="text-xs text-muted-foreground mt-1">{f.desc}</div>
            </button>
          );
        })}
      </div>

      <div>
        <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
          Recent exports
        </div>
        <div className="space-y-2">
          {list?.map((e: any) => (
            <div
              key={e.id}
              className="border rounded-lg bg-card p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium">{e.format}</div>
                <div className="text-xs text-muted-foreground">
                  {e.clipCount} clips · {e.audioCount} audio ·{" "}
                  {e.totalDurSec?.toFixed(1)}s ·{" "}
                  {new Date(e.createdAt).toLocaleString()}
                </div>
              </div>
              {e.fileUrl && (
                <a
                  href={e.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
                >
                  <Download className="w-3 h-3" /> Download
                </a>
              )}
            </div>
          ))}
          {(!list || list.length === 0) && (
            <div className="text-sm text-muted-foreground border-dashed border rounded-lg p-6 text-center">
              No exports yet. Pick a format above to create one.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
