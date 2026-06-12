"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, scenes as scenesApi } from "../../../../../../lib/api";
import { ScrollText } from "lucide-react";
import { cn } from "../../../../../../lib/utils";

export default function SidesPage() {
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: scene } = useQuery({
    queryKey: ["scene", project?.id, selectedId],
    queryFn: () => scenesApi.get(project.id, selectedId!),
    enabled: !!project?.id && !!selectedId,
  });

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <ScrollText className="w-5 h-5" /> Sides
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Per-scene extracts for actors and shoot-day handouts. Pick a scene to
        preview its content + cast.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4">
        <div className="border rounded-lg bg-card overflow-hidden">
          <div className="px-3 py-2 border-b text-[11px] uppercase tracking-wider text-muted-foreground">
            Scenes
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            {list?.map((s: any) => (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={cn(
                  "w-full text-left px-3 py-2 border-b text-xs hover:bg-accent/50",
                  selectedId === s.id && "bg-accent",
                )}
              >
                <div className="font-medium">
                  {s.sceneNumber}. {s.intExt}.
                </div>
                <div className="text-muted-foreground truncate">
                  {s.locationLabel} · {s.timeOfDay.replace("_", " ")}
                </div>
              </button>
            ))}
            {(!list || list.length === 0) && (
              <div className="p-4 text-xs text-muted-foreground text-center">
                No scenes.
              </div>
            )}
          </div>
        </div>

        <div className="border rounded-lg bg-card">
          {!selectedId && (
            <div className="p-8 text-sm text-muted-foreground text-center">
              Pick a scene on the left.
            </div>
          )}
          {scene && (
            <div className="p-4">
              <div className="border-b pb-3 mb-3">
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
                  Scene {scene.sceneNumber}
                </div>
                <div className="font-medium">{scene.heading}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {scene.intExt} · {scene.locationLabel} ·{" "}
                  {scene.timeOfDay.replace("_", " ")}
                </div>
                {scene.breakdowns?.filter(
                  (b: any) => b.element?.category === "CAST",
                ).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {scene.breakdowns
                      .filter((b: any) => b.element?.category === "CAST")
                      .map((b: any) => (
                        <span
                          key={b.id}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                        >
                          {b.element.name}
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <pre className="font-mono text-xs whitespace-pre-wrap text-foreground/85">
                {scene.content}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
