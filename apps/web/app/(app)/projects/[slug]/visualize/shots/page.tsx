"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { api, scenes, shots } from "../../../../../../lib/api";
import { Sparkles, FileUp } from "lucide-react";
import { toast } from "sonner";

export default function ShotsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: sceneList } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenes.list(project.id),
    enabled: !!project?.id,
  });

  const gen = useMutation({
    mutationFn: (sceneId: string) => shots.generate(project.id, sceneId),
    onSuccess: () => {
      toast.success("Shots generated");
      qc.invalidateQueries({ queryKey: ["scenes", project?.id] });
      qc.invalidateQueries({ queryKey: ["shots", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const importCsv = useMutation({
    mutationFn: (file: File) => shots.importCsv(project.id, file),
    onSuccess: (r) => {
      toast.success(`Imported ${r.imported} shots (${r.skipped} skipped)`);
      qc.invalidateQueries({ queryKey: ["scenes", project?.id] });
      qc.invalidateQueries({ queryKey: ["shots", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold mb-1">Shot List</h1>
          <p className="text-sm text-muted-foreground">
            Generate AI shot lists per scene, or import a CSV from StudioBinder
            / a spreadsheet.
          </p>
        </div>
        <div>
          <input
            type="file"
            ref={fileInput}
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importCsv.mutate(f);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileInput.current?.click()}
            disabled={importCsv.isPending}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent disabled:opacity-50"
          >
            <FileUp className="w-4 h-4" />
            {importCsv.isPending ? "Importing…" : "Import CSV"}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {sceneList?.map((s: any) => (
          <div key={s.id} className="border rounded-lg bg-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">
                  Scene {s.sceneNumber}
                </div>
                <div className="font-medium">{s.heading}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {s._count?.shots ?? 0} shots
                </div>
              </div>
              <button
                disabled={gen.isPending}
                onClick={() => gen.mutate(s.id)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                Generate
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
