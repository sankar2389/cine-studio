"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projects, demos } from "../../../lib/api";
import { Plus, Film, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../lib/api";

export default function ProjectsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["projects"],
    queryFn: () => projects.list(),
  });

  const loadDemo = useMutation({
    mutationFn: () => demos.loadInterstellar(),
    onSuccess: (r) => {
      toast.success(
        r.reused
          ? "Sample already exists — opening it"
          : "Sample loaded: Interstellar",
      );
      qc.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${r.project.slug}`);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api<{ success: boolean }>(`/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Project deleted");
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadDemo.mutate()}
            disabled={loadDemo.isPending}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent disabled:opacity-50"
            title="Loads the Interstellar sample project (screenplay + contacts + locations + tasks). Reads samples/screenplays/Interstellar.pdf."
          >
            <Sparkles className="w-4 h-4" />
            {loadDemo.isPending ? "Loading…" : "Load Interstellar sample"}
          </button>
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm hover:opacity-90"
          >
            <Plus className="w-4 h-4" /> New project
          </Link>
        </div>
      </div>

      {isLoading && <div className="text-muted-foreground">Loading…</div>}
      {error && (
        <div className="text-sm text-rose-700 dark:text-rose-400 border border-rose-400/30 rounded-md p-3 bg-rose-400/5">
          API not reachable — start it with{" "}
          <code className="font-mono">yarn start:api</code>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
        {data?.map((p: any) => (
          <div
            key={p.id}
            className="border rounded-lg p-4 bg-card hover:bg-accent/30 transition-colors group relative"
          >
            <button
              onClick={(e) => {
                e.preventDefault();
                if (
                  confirm(
                    `Delete "${p.title}"? Everything inside (scenes, shots, storyboards, clips) is removed.`,
                  )
                ) {
                  remove.mutate(p.id);
                }
              }}
              className="absolute top-2 right-2 p-1.5 rounded-md text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
              title="Delete project"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <Link href={`/projects/${p.slug}`} className="block">
              <div className="aspect-video bg-muted rounded-md mb-3 flex items-center justify-center">
                {p.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.posterUrl}
                    alt={p.title}
                    className="w-full h-full object-cover rounded-md"
                  />
                ) : (
                  <Film className="w-8 h-8 text-muted-foreground" />
                )}
              </div>
              <div className="font-medium">{p.title}</div>
              <div className="text-xs text-muted-foreground">
                {p.type} · {p.status}
              </div>
              <div className="text-[11px] text-muted-foreground mt-2">
                {p._count?.scenes ?? 0} scenes · {p._count?.shots ?? 0} shots ·{" "}
                {p._count?.storyboards ?? 0} boards
              </div>
            </Link>
          </div>
        ))}
        {data?.length === 0 && (
          <div className="text-sm text-muted-foreground col-span-full border-dashed border rounded-lg p-8 text-center">
            No projects yet.{" "}
            <Link href="/projects/new" className="text-primary underline">
              Create your first project
            </Link>{" "}
            or click <strong>Load Interstellar sample</strong> above.
          </div>
        )}
      </div>
    </div>
  );
}
