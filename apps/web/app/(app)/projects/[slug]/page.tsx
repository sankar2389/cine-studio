"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../../lib/api";
import {
  PenLine,
  Layers,
  Camera,
  BookImage,
  Film,
  ClipboardList,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

export default function ProjectDashboard() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
    enabled: !!slug,
  });

  const remove = useMutation({
    mutationFn: () =>
      api<{ success: boolean }>(`/projects/${data.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Project deleted");
      qc.invalidateQueries({ queryKey: ["projects"] });
      router.push("/projects");
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading)
    return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!data)
    return (
      <div className="p-8 text-rose-700 dark:text-rose-400">
        Project not found.
      </div>
    );

  const stages = [
    {
      label: "Write",
      href: `/projects/${slug}/write/screenplays`,
      icon: PenLine,
      count: data._count?.scenes,
      hint: "scenes",
    },
    {
      label: "Breakdown",
      href: `/projects/${slug}/breakdown`,
      icon: Layers,
      count: data._count?.characters,
      hint: "characters",
    },
    {
      label: "Shot List",
      href: `/projects/${slug}/visualize/shots`,
      icon: Camera,
      count: data._count?.shots,
      hint: "shots",
    },
    {
      label: "Storyboards",
      href: `/projects/${slug}/visualize/storyboards`,
      icon: BookImage,
      count: data._count?.storyboards,
      hint: "boards",
    },
    {
      label: "AI Videos",
      href: `/projects/${slug}/visualize/videos`,
      icon: Film,
      count: data._count?.videoClips,
      hint: "clips",
    },
    {
      label: "Call Sheets",
      href: `/projects/${slug}/shoot/callsheets`,
      icon: ClipboardList,
      count: 0,
      hint: "sheets",
    },
  ];

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-muted-foreground">
            {data.type} · {data.status}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight mt-1">
            {data.title}
          </h1>
          {data.logline && (
            <p className="text-muted-foreground mt-2 max-w-3xl">
              {data.logline}
            </p>
          )}
        </div>
        <button
          onClick={() => {
            if (
              confirm(
                `Delete "${data.title}"? Everything inside (scenes, shots, storyboards, clips, audio, exports) is removed permanently.`,
              )
            ) {
              remove.mutate();
            }
          }}
          disabled={remove.isPending}
          className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-md border border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 shrink-0"
          title="Delete project"
        >
          <Trash2 className="w-3.5 h-3.5" />
          {remove.isPending ? "Deleting…" : "Delete project"}
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-8">
        {stages.map(({ label, href, icon: Icon, count, hint }) => (
          <Link
            key={label}
            href={href}
            className="border rounded-lg p-4 bg-card hover:bg-accent/30 transition-colors"
          >
            <Icon className="w-5 h-5 text-primary mb-2" />
            <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
              {label}
            </div>
            <div className="text-2xl font-semibold mt-1">{count ?? 0}</div>
            <div className="text-[11px] text-muted-foreground">{hint}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
