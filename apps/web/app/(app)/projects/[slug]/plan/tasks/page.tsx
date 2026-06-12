"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, tasks } from "../../../../../../lib/api";
import { CheckSquare, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const STATUSES = [
  "TODO",
  "IN_PROGRESS",
  "BLOCKED",
  "REVIEW",
  "DONE",
  "CANCELLED",
];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "bg-muted text-muted-foreground border",
  MEDIUM: "bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30",
  HIGH: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  URGENT: "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30",
};

export default function ProjectTasksPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["tasks", project?.id],
    queryFn: () => tasks.list(project.id),
    enabled: !!project?.id,
  });

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("MEDIUM");

  const create = useMutation({
    mutationFn: () =>
      tasks.create({ title, priority, projectId: project.id, status: "TODO" }),
    onSuccess: () => {
      toast.success("Task added");
      qc.invalidateQueries({ queryKey: ["tasks", project.id] });
      setTitle("");
    },
    onError: (e: any) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: any) => tasks.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks", project.id] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => tasks.remove(id),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["tasks", project.id] });
    },
  });

  const byStatus = STATUSES.reduce((acc: any, s) => {
    acc[s] = (list ?? []).filter((t: any) => t.status === s);
    return acc;
  }, {});

  return (
    <div className="p-8 max-w-7xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <CheckSquare className="w-5 h-5" /> Tasks ({list?.length ?? 0})
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Project-scoped to-dos. Kanban-style by status.
      </p>

      <div className="border rounded-lg bg-card p-3 mb-6 flex items-center gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New task title"
          onKeyDown={(e) => {
            if (e.key === "Enter" && title) create.mutate();
          }}
          className="flex-1 px-2 py-1 rounded border bg-background text-sm"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="px-2 py-1 rounded border bg-background text-sm"
        >
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          onClick={() => create.mutate()}
          disabled={!title || create.isPending}
          className="px-3 py-1 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
        >
          <Plus className="w-3 h-3 inline" /> Add
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {STATUSES.filter((s) => s !== "CANCELLED").map((s) => (
          <div key={s} className="border rounded-lg bg-card overflow-hidden">
            <div className="px-3 py-2 border-b text-xs font-medium flex items-center justify-between">
              <span>{s.replace("_", " ")}</span>
              <span className="text-muted-foreground text-[10px]">
                {byStatus[s].length}
              </span>
            </div>
            <div className="p-2 space-y-1.5 min-h-[100px]">
              {byStatus[s].map((t: any) => (
                <div
                  key={t.id}
                  className="border rounded-md p-2 bg-background text-xs group"
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="font-medium">{t.title}</div>
                    <button
                      onClick={() => {
                        if (confirm("Delete?")) remove.mutate(t.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-rose-700 dark:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    <span
                      className={`text-[9px] px-1 py-0.5 rounded border ${PRIORITY_COLORS[t.priority]}`}
                    >
                      {t.priority}
                    </span>
                    {t.dueAt && (
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(t.dueAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) =>
                      update.mutate({
                        id: t.id,
                        data: { status: e.target.value },
                      })
                    }
                    className="mt-1.5 w-full text-[10px] px-1 py-0.5 rounded border bg-background"
                  >
                    {STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
