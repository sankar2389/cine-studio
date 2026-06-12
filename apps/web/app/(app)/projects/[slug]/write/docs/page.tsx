"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, projects } from "../../../../../../lib/api";
import { toast } from "sonner";
import { FileText } from "lucide-react";

export default function DocsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });

  const [synopsis, setSynopsis] = useState("");
  const [logline, setLogline] = useState("");
  const [genre, setGenre] = useState("");
  useEffect(() => {
    if (project) {
      setSynopsis(project.synopsis ?? "");
      setLogline(project.logline ?? "");
      setGenre((project.genre ?? []).join(", "));
    }
  }, [project]);

  const save = useMutation({
    mutationFn: () =>
      projects.update(project.id, {
        synopsis: synopsis || null,
        logline: logline || null,
        genre: genre
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["project", slug] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <FileText className="w-5 h-5" /> Project docs
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Logline, synopsis, and genre tags. The breakdown + prompt compiler use
        these as context.
      </p>

      <div className="space-y-4">
        <Field label="Logline (one-sentence pitch)">
          <input
            value={logline}
            onChange={(e) => setLogline(e.target.value)}
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </Field>
        <Field label="Genre (comma-separated)">
          <input
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            placeholder="comedy, slice-of-life, coming-of-age"
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </Field>
        <Field label="Synopsis">
          <textarea
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            rows={10}
            className="w-full px-3 py-2 rounded-md border bg-background resize-y"
          />
        </Field>
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending || !project?.id}
          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
        >
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: any) {
  return (
    <label className="block">
      <span className="block text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
        {label}
      </span>
      {children}
    </label>
  );
}
