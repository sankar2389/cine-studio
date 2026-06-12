"use client";

import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import dynamic from "next/dynamic";
import { api, screenplays } from "../../../../../../../../lib/api";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

// Lexical imports are ~70 KB, dynamic-import so they're not in the main bundle.
const ScreenplayEditor = dynamic(
  () =>
    import("../../../../../../../../components/screenplay-editor").then(
      (m) => m.ScreenplayEditor,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="p-8">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

export default function ScreenplayEditorPage() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: sp, isLoading } = useQuery({
    queryKey: ["screenplay", project?.id, id],
    queryFn: () => screenplays.get(project.id, id),
    enabled: !!project?.id && !!id,
  });

  const [title, setTitle] = useState("");

  const save = useMutation({
    mutationFn: (rawText: string) =>
      api(`/projects/${project.id}/screenplays/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ rawText, title: title || sp?.title }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["screenplay", project?.id, id] });
      qc.invalidateQueries({ queryKey: ["screenplays", project?.id] });
      qc.invalidateQueries({ queryKey: ["scenes", project?.id] });
    },
  });

  if (isLoading || !sp) {
    return (
      <div className="p-8 flex items-center gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading screenplay…
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="border-b px-4 py-2 flex items-center gap-3 shrink-0 bg-card">
        <Link
          href={`/projects/${slug}/write/screenplays`}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Screenplays
        </Link>
        <div className="h-4 border-l mx-1" />
        <input
          value={title || sp.title}
          onChange={(e) => setTitle(e.target.value)}
          className="font-medium bg-transparent border-none outline-none flex-1 text-sm"
        />
        <div className="text-[11px] text-muted-foreground">
          {sp._count?.scenes ?? sp.scenes?.length ?? 0} scenes · v{sp.version}
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ScreenplayEditor
          initialText={sp.rawText ?? ""}
          onSave={async (text) => {
            await save.mutateAsync(text);
            if (save.error) toast.error(save.error.message);
          }}
        />
      </div>
    </div>
  );
}
