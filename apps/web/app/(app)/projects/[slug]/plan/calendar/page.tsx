"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api, tasks } from "../../../../../../lib/api";
import { Calendar } from "lucide-react";

export default function CalendarPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["tasks", project?.id],
    queryFn: () => tasks.list(project.id),
    enabled: !!project?.id,
  });

  const grouped = useMemo(() => {
    const m = new Map<string, any[]>();
    (list ?? [])
      .filter(
        (t: any) => t.dueAt && t.status !== "DONE" && t.status !== "CANCELLED",
      )
      .sort(
        (a: any, b: any) =>
          new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
      )
      .forEach((t: any) => {
        const key = new Date(t.dueAt).toDateString();
        const arr = m.get(key) ?? [];
        arr.push(t);
        m.set(key, arr);
      });
    return Array.from(m.entries());
  }, [list]);

  const overdue = (list ?? []).filter(
    (t: any) =>
      t.dueAt &&
      new Date(t.dueAt) < new Date() &&
      t.status !== "DONE" &&
      t.status !== "CANCELLED",
  );

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Calendar className="w-5 h-5" /> Calendar
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Tasks with due dates, grouped by day. Overdue tasks bubble up first.
      </p>

      {overdue.length > 0 && (
        <div className="mb-6">
          <div className="text-[11px] text-rose-700 dark:text-rose-400 uppercase tracking-wider mb-2">
            Overdue ({overdue.length})
          </div>
          <div className="space-y-1">
            {overdue.map((t: any) => (
              <div
                key={t.id}
                className="border border-rose-500/30 bg-rose-500/5 rounded-md px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{t.title}</span>
                  <span className="text-xs text-rose-700 dark:text-rose-400">
                    {new Date(t.dueAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {grouped.map(([day, items]) => (
        <div key={day} className="mb-4">
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
            {day}
          </div>
          <div className="space-y-1">
            {items.map((t: any) => (
              <div
                key={t.id}
                className="border rounded-md bg-card px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{t.title}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                    {t.priority}
                  </span>
                </div>
                {t.description && (
                  <div className="text-xs text-muted-foreground mt-1">
                    {t.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {grouped.length === 0 && overdue.length === 0 && (
        <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
          No tasks with due dates. Add some on the Tasks page.
        </div>
      )}
    </div>
  );
}
