"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";

export default function TasksPage() {
  const { data } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => api<any[]>("/tasks"),
  });
  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold mb-6">Tasks</h1>
      <div className="border rounded-lg bg-card divide-y">
        {data?.map((t: any) => (
          <div
            key={t.id}
            className="px-4 py-3 flex items-center justify-between"
          >
            <div>
              <div className="font-medium">{t.title}</div>
              <div className="text-xs text-muted-foreground">
                {t.status} · {t.priority}
              </div>
            </div>
            {t.dueAt && (
              <div className="text-xs text-muted-foreground">
                {new Date(t.dueAt).toLocaleDateString()}
              </div>
            )}
          </div>
        ))}
        {(!data || data.length === 0) && (
          <div className="px-4 py-6 text-sm text-muted-foreground">
            No tasks yet.
          </div>
        )}
      </div>
    </div>
  );
}
