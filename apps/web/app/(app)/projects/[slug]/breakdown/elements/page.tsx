"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, breakdown } from "../../../../../../lib/api";
import { Boxes } from "lucide-react";

const CATEGORY_COLOR: Record<string, string> = {
  CAST: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  EXTRAS:
    "bg-amber-500/10 text-amber-800 dark:text-amber-200/80 border-amber-500/20",
  PROPS: "bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30",
  WARDROBE:
    "bg-pink-500/15 text-pink-800 dark:text-pink-300 border-pink-500/30",
  MAKEUP:
    "bg-pink-500/10 text-pink-800 dark:text-pink-200/80 border-pink-500/20",
  HAIR: "bg-pink-500/10 text-pink-800 dark:text-pink-200/80 border-pink-500/20",
  VEHICLES:
    "bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30",
  ANIMALS:
    "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
  SET_DRESSING:
    "bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-500/30",
  SPECIAL_EFFECTS:
    "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30",
  VISUAL_EFFECTS:
    "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30",
  STUNTS: "bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30",
  WEAPONS: "bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30",
  GREENERY:
    "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
  SOUND_EFFECTS:
    "bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/30",
  MUSIC: "bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/30",
  CAMERA:
    "bg-slate-500/15 text-slate-800 dark:text-slate-300 border-slate-500/30",
  LIGHTING:
    "bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border-yellow-500/30",
  GRIP: "bg-slate-500/15 text-slate-800 dark:text-slate-300 border-slate-500/30",
  OTHER: "bg-muted text-muted-foreground border",
};

export default function ElementsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data } = useQuery({
    queryKey: ["breakdown", project?.id],
    queryFn: () => breakdown.get(project.id),
    enabled: !!project?.id,
  });

  const [filter, setFilter] = useState<string>("ALL");

  const elementsByCategory = useMemo(() => {
    const m = new Map<string, any[]>();
    (data?.elements ?? []).forEach((e: any) => {
      const arr = m.get(e.category) ?? [];
      arr.push(e);
      m.set(e.category, arr);
    });
    return m;
  }, [data]);

  const cats = Array.from(elementsByCategory.keys()).sort();

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Boxes className="w-5 h-5" /> Elements
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Every breakdown element grouped by category. Populated by AI extraction.
      </p>

      {cats.length === 0 && (
        <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
          No elements yet. Run AI extraction from the Breakdown page first.
        </div>
      )}

      {cats.length > 0 && (
        <>
          <div className="flex flex-wrap gap-1 mb-4">
            <button
              onClick={() => setFilter("ALL")}
              className={`text-xs px-2 py-1 rounded border ${filter === "ALL" ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}
            >
              All ({data?.elements?.length ?? 0})
            </button>
            {cats.map((c) => (
              <button
                key={c}
                onClick={() => setFilter(c)}
                className={`text-xs px-2 py-1 rounded border ${filter === c ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}
              >
                {c.replace(/_/g, " ")} ({elementsByCategory.get(c)!.length})
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {cats
              .filter((c) => filter === "ALL" || c === filter)
              .map((c) => (
                <div key={c}>
                  <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
                    {c.replace(/_/g, " ")}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {elementsByCategory.get(c)!.map((el: any) => (
                      <div
                        key={el.id}
                        className="border rounded-md p-2 bg-card text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border ${CATEGORY_COLOR[c] ?? CATEGORY_COLOR.OTHER}`}
                          >
                            {c}
                          </span>
                          <span className="font-medium truncate">
                            {el.name}
                          </span>
                        </div>
                        {el.description && (
                          <div className="text-xs text-muted-foreground line-clamp-2 mt-1">
                            {el.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
