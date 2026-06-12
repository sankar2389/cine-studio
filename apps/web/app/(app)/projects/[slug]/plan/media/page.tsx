"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, media } from "../../../../../../lib/api";
import { Folder } from "lucide-react";

const KINDS = [
  "ALL",
  "IMAGE",
  "VIDEO",
  "AUDIO",
  "DOCUMENT",
  "CHARACTER_REFERENCE",
  "STYLE_REFERENCE",
  "STORYBOARD_REFERENCE",
  "GENERATED_IMAGE",
  "GENERATED_VIDEO",
];

export default function MediaLibraryPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const [kind, setKind] = useState<string>("ALL");
  const { data: list } = useQuery({
    queryKey: ["media", project?.id, kind],
    queryFn: () => media.list(project.id, kind === "ALL" ? undefined : kind),
    enabled: !!project?.id,
  });

  return (
    <div className="p-8 max-w-7xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Folder className="w-5 h-5" /> Media library
      </h1>
      <p className="text-sm text-muted-foreground mb-4">
        Every asset uploaded or generated for this project. Filterable by kind.
      </p>

      <div className="flex flex-wrap gap-1 mb-4">
        {KINDS.map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`text-xs px-2 py-1 rounded border ${kind === k ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}
          >
            {k.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
        {list?.map((m: any) => (
          <a
            key={m.id}
            href={m.url}
            target="_blank"
            rel="noreferrer"
            className="border rounded-md overflow-hidden bg-muted aspect-square group"
          >
            {m.kind?.includes("VIDEO") || m.mimeType?.startsWith("video") ? (
              <video src={m.url} className="w-full h-full object-cover" muted />
            ) : m.kind?.includes("AUDIO") || m.mimeType?.startsWith("audio") ? (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground px-2 text-center">
                {m.filename}
              </div>
            ) : m.kind === "DOCUMENT" ? (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground px-2 text-center">
                📄 {m.filename}
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={m.url}
                alt={m.filename}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            )}
          </a>
        ))}
      </div>
      {(!list || list.length === 0) && (
        <div className="border-dashed border rounded-md p-8 text-center text-sm text-muted-foreground">
          No {kind === "ALL" ? "media" : kind.replace(/_/g, " ").toLowerCase()}{" "}
          yet.
        </div>
      )}
    </div>
  );
}
