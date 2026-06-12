"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api, breakdown, scenes } from "../../../../../../lib/api";
import { FileBarChart } from "lucide-react";

export default function ReportsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: bd } = useQuery({
    queryKey: ["breakdown", project?.id],
    queryFn: () => breakdown.get(project.id),
    enabled: !!project?.id,
  });
  const { data: sceneList } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenes.list(project.id),
    enabled: !!project?.id,
  });

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    (bd?.elements ?? []).forEach((e: any) =>
      map.set(e.category, (map.get(e.category) ?? 0) + 1),
    );
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [bd]);

  const sceneStats = useMemo(() => {
    const intExt = { INT: 0, EXT: 0, INT_EXT: 0 };
    const tod: Record<string, number> = {};
    (sceneList ?? []).forEach((s: any) => {
      intExt[s.intExt as keyof typeof intExt] =
        (intExt[s.intExt as keyof typeof intExt] ?? 0) + 1;
      tod[s.timeOfDay] = (tod[s.timeOfDay] ?? 0) + 1;
    });
    return { intExt, tod };
  }, [sceneList]);

  const charactersInMostScenes = useMemo(() => {
    if (!bd?.scenes) return [] as Array<{ name: string; count: number }>;
    const counts = new Map<string, number>();
    bd.scenes.forEach((s: any) => {
      (s.breakdowns ?? [])
        .filter((b: any) => b.element?.category === "CAST")
        .forEach((b: any) => {
          counts.set(b.element.name, (counts.get(b.element.name) ?? 0) + 1);
        });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }))
      .slice(0, 12);
  }, [bd]);

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <FileBarChart className="w-5 h-5" /> Reports
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Aggregate breakdown stats — scene mix, element categories, character
        workload.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <StatCard label="Scenes" value={sceneList?.length ?? 0} />
        <StatCard label="Characters" value={bd?.characters?.length ?? 0} />
        <StatCard label="Elements" value={bd?.elements?.length ?? 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Scenes by INT/EXT">
          {Object.entries(sceneStats.intExt).map(([k, v]) => (
            <Bar
              key={k}
              label={k.replace("_", "/")}
              value={v}
              max={sceneList?.length ?? 1}
            />
          ))}
        </Section>
        <Section title="Scenes by time of day">
          {Object.entries(sceneStats.tod)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <Bar
                key={k}
                label={k.replace("_", " ")}
                value={v}
                max={sceneList?.length ?? 1}
              />
            ))}
        </Section>
        <Section title="Elements by category">
          {categoryCounts.map(([k, v]) => (
            <Bar
              key={k}
              label={k.replace(/_/g, " ")}
              value={v}
              max={categoryCounts[0]?.[1] ?? 1}
            />
          ))}
          {categoryCounts.length === 0 && <Empty />}
        </Section>
        <Section title="Top characters by scene count">
          {charactersInMostScenes.map((c) => (
            <Bar
              key={c.name}
              label={c.name}
              value={c.count}
              max={charactersInMostScenes[0]?.count ?? 1}
            />
          ))}
          {charactersInMostScenes.length === 0 && <Empty />}
        </Section>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="border rounded-lg p-4 bg-card">
      <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
        {label}
      </div>
      <div className="text-3xl font-semibold mt-1">{value}</div>
    </div>
  );
}

function Section({ title, children }: any) {
  return (
    <div className="border rounded-lg bg-card">
      <div className="px-4 py-2 border-b font-medium text-sm">{title}</div>
      <div className="p-3 space-y-1">{children}</div>
    </div>
  );
}

function Bar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const pct = Math.max(2, (value / Math.max(max, 1)) * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="truncate">{label}</span>
        <span className="text-muted-foreground">{value}</span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-0.5">
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="text-xs text-muted-foreground italic">
      Run AI extraction to populate.
    </div>
  );
}
