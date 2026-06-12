"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  api,
  callsheets,
  scenes as scenesApi,
} from "../../../../../../lib/api";
import { ClipboardList, FileDown, Plus } from "lucide-react";
import { toast } from "sonner";

export default function CallSheetsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["callsheets", project?.id],
    queryFn: () => callsheets.list(project.id),
    enabled: !!project?.id,
  });
  const { data: sceneList } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenesApi.list(project.id),
    enabled: !!project?.id,
  });

  const [showForm, setShowForm] = useState(false);
  const [shootDay, setShootDay] = useState(1);
  const [shootDate, setShootDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [selectedScenes, setSelectedScenes] = useState<Set<string>>(new Set());

  const draft = useMutation({
    mutationFn: () =>
      callsheets.draft(project.id, {
        shootDay,
        shootDate: new Date(shootDate).toISOString(),
        sceneIds: Array.from(selectedScenes),
      }),
    onSuccess: () => {
      toast.success("Call sheet drafted");
      qc.invalidateQueries({ queryKey: ["callsheets", project.id] });
      setShowForm(false);
      setSelectedScenes(new Set());
    },
    onError: (e: any) => toast.error(e.message),
  });

  const exportPdf = useMutation({
    mutationFn: (id: string) => callsheets.exportPdf(project.id, id),
    onSuccess: (r) => {
      toast.success("PDF ready");
      if (r.url) window.open(r.url, "_blank");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <ClipboardList className="w-5 h-5" /> Call sheets
          </h1>
          <p className="text-sm text-muted-foreground">
            Per-shoot-day handouts with scenes, cast, location, weather.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm"
        >
          <Plus className="w-4 h-4" /> Draft call sheet
        </button>
      </div>

      {showForm && (
        <div className="border rounded-lg p-4 bg-card mb-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">
              <span className="block text-muted-foreground mb-1">
                Shoot day
              </span>
              <input
                type="number"
                min={1}
                value={shootDay}
                onChange={(e) => setShootDay(parseInt(e.target.value) || 1)}
                className="w-full px-2 py-1 rounded border bg-background text-sm"
              />
            </label>
            <label className="text-xs">
              <span className="block text-muted-foreground mb-1">
                Shoot date
              </span>
              <input
                type="date"
                value={shootDate}
                onChange={(e) => setShootDate(e.target.value)}
                className="w-full px-2 py-1 rounded border bg-background text-sm"
              />
            </label>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">
              Pick scenes:
            </div>
            <div className="border rounded max-h-48 overflow-y-auto p-2 bg-background space-y-1">
              {sceneList?.map((s: any) => (
                <label key={s.id} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedScenes.has(s.id)}
                    onChange={(e) => {
                      const n = new Set(selectedScenes);
                      e.target.checked ? n.add(s.id) : n.delete(s.id);
                      setSelectedScenes(n);
                    }}
                  />
                  <span>
                    {s.sceneNumber}. {s.heading}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => draft.mutate()}
              disabled={!selectedScenes.size || draft.isPending}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              {draft.isPending ? "Drafting…" : "Create"}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-md border text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {list?.map((cs: any) => (
          <div
            key={cs.id}
            className="border rounded-lg bg-card p-3 flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-medium">
                Day {cs.shootDay} · {new Date(cs.shootDate).toDateString()}
              </div>
              <div className="text-xs text-muted-foreground">
                {cs.scenes?.length ?? 0} scenes
                {cs.location && ` · ${cs.location.name}`}
              </div>
            </div>
            <button
              onClick={() => exportPdf.mutate(cs.id)}
              disabled={exportPdf.isPending}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent disabled:opacity-50"
            >
              <FileDown className="w-3 h-3" /> PDF
            </button>
          </div>
        ))}
        {(!list || list.length === 0) && (
          <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
            No call sheets yet.
          </div>
        )}
      </div>
    </div>
  );
}
