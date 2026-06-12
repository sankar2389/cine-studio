"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, media } from "../../../../../../lib/api";
import { ImageIcon } from "lucide-react";
import { FileUpload } from "../../../../../../components/file-upload";

const KINDS = [
  { key: "ALL", label: "All references" },
  { key: "CHARACTER_REFERENCE", label: "Character refs" },
  { key: "STYLE_REFERENCE", label: "Style refs" },
  { key: "STORYBOARD_REFERENCE", label: "Storyboard refs" },
  { key: "IMAGE", label: "Other images" },
];

export default function LookbooksPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const [kind, setKind] = useState<string>("ALL");
  const [uploadKind, setUploadKind] = useState<
    "CHARACTER_REFERENCE" | "STYLE_REFERENCE" | "STORYBOARD_REFERENCE" | "IMAGE"
  >("STYLE_REFERENCE");
  const { data: items, refetch } = useQuery({
    queryKey: ["media", project?.id, kind],
    queryFn: () => media.list(project.id, kind === "ALL" ? undefined : kind),
    enabled: !!project?.id,
  });
  const [staged, setStaged] = useState<string | null>(null);

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <ImageIcon className="w-5 h-5" /> Lookbooks
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Reference images that feed the prompt compiler. Upload
        mood/style/character refs here once; they're pulled into every
        storyboard prompt that needs them.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-1">
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
            Upload to lookbook
          </div>
          <div className="space-y-2">
            <select
              value={uploadKind}
              onChange={(e) => setUploadKind(e.target.value as any)}
              className="w-full px-3 py-2 rounded-md border bg-background text-sm"
            >
              <option value="STYLE_REFERENCE">Style ref</option>
              <option value="CHARACTER_REFERENCE">Character ref</option>
              <option value="STORYBOARD_REFERENCE">Storyboard ref</option>
              <option value="IMAGE">Other image</option>
            </select>
            <FileUpload
              value={staged ?? undefined}
              onChange={(url) => {
                setStaged(url);
                if (url) refetch();
              }}
              projectId={project?.id}
              kind={uploadKind}
              label="Drop image"
            />
            {staged && (
              <button
                onClick={() => setStaged(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear staged
              </button>
            )}
          </div>
        </div>

        <div className="md:col-span-2">
          <div className="flex flex-wrap gap-1 mb-3">
            {KINDS.map((k) => (
              <button
                key={k.key}
                onClick={() => setKind(k.key)}
                className={`text-xs px-2 py-1 rounded border ${kind === k.key ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {items?.map((m: any) => (
              <a
                key={m.id}
                href={m.url}
                target="_blank"
                rel="noreferrer"
                className="aspect-square border rounded-md overflow-hidden bg-muted group"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.url}
                  alt={m.filename}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </a>
            ))}
          </div>
          {(!items || items.length === 0) && (
            <div className="text-sm text-muted-foreground border-dashed border rounded-md p-6 text-center">
              No{" "}
              {kind === "ALL"
                ? "images"
                : KINDS.find((k) => k.key === kind)?.label?.toLowerCase()}{" "}
              yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
