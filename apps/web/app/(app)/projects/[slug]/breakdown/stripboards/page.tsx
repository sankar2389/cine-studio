"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api, scenes as scenesApi } from "../../../../../../lib/api";
import { Rows3 } from "lucide-react";
import { cn } from "../../../../../../lib/utils";

const COLORS: Record<string, string> = {
  DAY: "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200",
  MORNING:
    "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200",
  AFTERNOON:
    "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200",
  EVENING:
    "bg-orange-500/10 border-orange-500/30 text-orange-800 dark:text-orange-200",
  DUSK: "bg-orange-500/10 border-orange-500/30 text-orange-800 dark:text-orange-200",
  NIGHT:
    "bg-indigo-500/10 border-indigo-500/30 text-indigo-800 dark:text-indigo-200",
  DAWN: "bg-violet-500/10 border-violet-500/30 text-violet-800 dark:text-violet-200",
  CONTINUOUS:
    "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200",
  LATER:
    "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200",
  UNSPECIFIED: "bg-muted border text-muted-foreground",
};

export default function StripboardsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenesApi.list(project.id),
    enabled: !!project?.id,
  });

  const byLocation = useMemo(() => {
    const m = new Map<string, any[]>();
    (list ?? []).forEach((s: any) => {
      const key = s.locationLabel || "(no location)";
      const arr = m.get(key) ?? [];
      arr.push(s);
      m.set(key, arr);
    });
    return Array.from(m.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [list]);

  return (
    <div className="p-8 max-w-7xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Rows3 className="w-5 h-5" /> Stripboard
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Scenes grouped by location — a board view for planning shoot days. Cards
        are colored by time of day.
      </p>

      {(!list || list.length === 0) && (
        <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
          No scenes yet. Add a screenplay first.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {byLocation.map(([loc, sceneArr]) => (
          <div key={loc} className="border rounded-lg bg-card overflow-hidden">
            <div className="px-3 py-2 border-b flex items-center justify-between">
              <div className="font-medium text-sm truncate">{loc}</div>
              <div className="text-[10px] text-muted-foreground">
                {sceneArr.length} scenes
              </div>
            </div>
            <div className="p-2 space-y-1">
              {sceneArr.map((s: any) => (
                <div
                  key={s.id}
                  className={cn(
                    "border rounded px-2 py-1.5 text-xs",
                    COLORS[s.timeOfDay] ?? COLORS.UNSPECIFIED,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.sceneNumber}.</span>
                    <span className="opacity-70 text-[10px]">
                      {s.intExt} · {s.timeOfDay.replace("_", " ")}
                    </span>
                  </div>
                  <div className="truncate mt-0.5">{s.heading}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
