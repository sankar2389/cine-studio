"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  aiProviders,
  api,
  shots,
  storyboards,
} from "../../../../../../lib/api";
import {
  Sparkles,
  ImageIcon,
  Loader2,
  AlertCircle,
  Check,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { FileUpload } from "../../../../../../components/file-upload";
import { JobStatusBadge } from "../../../../../../components/job-status-badge";
import { CostPreflight } from "../../../../../../components/cost-preflight";
import { cn } from "../../../../../../lib/utils";

export default function StoryboardsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: shotList } = useQuery({
    queryKey: ["shots", project?.id],
    queryFn: () => shots.list(project.id),
    enabled: !!project?.id,
    refetchInterval: (q) => {
      const list = (q.state.data as any[]) || [];
      const anyRunning = list.some((s) =>
        s.storyboards?.some(
          (b: any) => b.status === "PENDING" || b.status === "RUNNING",
        ),
      );
      return anyRunning ? 3000 : false;
    },
  });
  const { data: providers } = useQuery({
    queryKey: ["providers", "IMAGE"],
    queryFn: () => aiProviders.list("IMAGE"),
  });

  const [providerKey, setProviderKey] = useState("fal");
  const [modelKey, setModelKey] = useState("");
  const [characterRefUrl, setCharacterRefUrl] = useState<string | null>(null);
  const [styleRefUrl, setStyleRefUrl] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [numVariants, setNumVariants] = useState(1);
  const [previewShotId, setPreviewShotId] = useState<string | null>(null);

  const selectedProvider = providers?.find((p: any) => p.key === providerKey);
  useEffect(() => {
    if (selectedProvider && !modelKey)
      setModelKey(selectedProvider.models[0]?.modelKey || "");
  }, [providerKey, selectedProvider, modelKey]);

  const { data: preview } = useQuery({
    queryKey: ["storyboard-preview", project?.id, previewShotId],
    queryFn: () => storyboards.preview(project.id, previewShotId!),
    enabled: !!project?.id && !!previewShotId,
  });

  const gen = useMutation({
    mutationFn: (shotId: string) =>
      storyboards.generate(project.id, {
        shotId,
        providerKey,
        modelKey: modelKey || undefined,
        characterRefUrl: characterRefUrl || undefined,
        styleRefUrl: styleRefUrl || undefined,
        aspectRatio,
        numVariants,
      }),
    onSuccess: () => {
      toast.success(
        `${numVariants > 1 ? `${numVariants} variants` : "Storyboard"} queued`,
      );
      qc.invalidateQueries({ queryKey: ["shots", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const selectVariant = useMutation({
    mutationFn: ({ id }: { id: string }) => storyboards.select(project.id, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["shots", project?.id] }),
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-7xl">
      <h1 className="text-2xl font-semibold mb-1">Storyboards</h1>
      <p className="text-sm text-muted-foreground mb-4">
        Reference images keep characters & style consistent. Every regeneration
        is preserved as a variant — pick the best one.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-4">
        <div className="space-y-3 lg:col-span-2">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Provider">
              <select
                value={providerKey}
                onChange={(e) => {
                  setProviderKey(e.target.value);
                  setModelKey("");
                }}
                className="w-full px-3 py-2 rounded-md border bg-background"
              >
                {providers?.map((p: any) => (
                  <option key={p.key} value={p.key}>
                    {p.displayName}
                    {!p.isConfigured ? " (no key)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Aspect">
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full px-3 py-2 rounded-md border bg-background"
              >
                {["16:9", "2.39:1", "1:1", "9:16", "4:3"].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Field label="Variants">
              <input
                type="number"
                min={1}
                max={6}
                value={numVariants}
                onChange={(e) => setNumVariants(parseInt(e.target.value) || 1)}
                className="w-full px-3 py-2 rounded-md border bg-background"
              />
            </Field>
          </div>
          <Field label="Model">
            <select
              value={modelKey}
              onChange={(e) => setModelKey(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
            >
              {selectedProvider?.models?.map((m: any) => (
                <option key={m.modelKey} value={m.modelKey}>
                  {m.displayName}
                  {m.supportsRefImage ? " · ref" : ""}
                </option>
              ))}
            </select>
          </Field>
          <CostPreflight
            providerKey={providerKey}
            modelKey={modelKey}
            numImages={1}
            numVariants={numVariants}
            label={`Per shot · ${numVariants} variant${numVariants > 1 ? "s" : ""}`}
          />
        </div>

        <FileUpload
          value={characterRefUrl || undefined}
          onChange={setCharacterRefUrl}
          projectId={project?.id}
          kind="CHARACTER_REFERENCE"
          label="Character ref"
        />
        <FileUpload
          value={styleRefUrl || undefined}
          onChange={setStyleRefUrl}
          projectId={project?.id}
          kind="STYLE_REFERENCE"
          label="Style ref"
        />
      </div>

      {/* Prompt preview for the currently inspected shot */}
      {preview && previewShotId && (
        <div className="border rounded-lg bg-card p-3 mb-4 text-xs">
          <div className="flex items-center justify-between mb-1">
            <div className="font-medium">Compiled prompt for shot</div>
            <button
              onClick={() => setPreviewShotId(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              close
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2 mt-2">
            {Object.entries(preview.layers).map(([k, v]) => (
              <div key={k} className="border rounded p-2 bg-background">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {k}
                </div>
                <div className="mt-1 text-foreground/90 line-clamp-3">
                  {String(v) || "—"}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 font-mono text-foreground/80 p-2 bg-background rounded border">
            {preview.finalPrompt}
          </div>
          {preview.referenceUrls.length > 0 && (
            <div className="mt-2 flex gap-1">
              {preview.referenceUrls.map((u: string) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={u}
                  src={u}
                  alt="ref"
                  className="w-12 h-12 object-cover rounded border"
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shotList?.map((shot: any) => {
          const variants = (shot.storyboards ?? []) as any[];
          const selected =
            variants.find((b) => b.isSelected) ?? variants[variants.length - 1];
          return (
            <div
              key={shot.id}
              className="border rounded-lg bg-card overflow-hidden"
            >
              <div className="aspect-video bg-muted flex items-center justify-center relative">
                {selected?.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.imageUrl}
                    alt="board"
                    className="w-full h-full object-cover"
                  />
                ) : selected?.status === "PENDING" ||
                  selected?.status === "RUNNING" ? (
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <div className="text-xs">
                      {selected.status === "RUNNING"
                        ? "Generating…"
                        : "Queued…"}
                    </div>
                  </div>
                ) : selected?.status === "FAILED" ? (
                  <div className="flex flex-col items-center gap-2 text-rose-700 dark:text-rose-400 px-4 text-center">
                    <AlertCircle className="w-6 h-6" />
                    <div className="text-xs">
                      {selected.errorMessage || "Generation failed"}
                    </div>
                  </div>
                ) : (
                  <ImageIcon className="w-8 h-8 text-muted-foreground" />
                )}
                {selected?.status && (
                  <JobStatusBadge
                    status={selected.status}
                    className="absolute top-2 right-2"
                  />
                )}
              </div>
              <div className="p-3">
                <div className="text-xs text-muted-foreground">
                  Scene {shot.scene?.sceneNumber} · Shot {shot.shotNumber}
                </div>
                <div className="text-sm font-medium line-clamp-2 mt-1">
                  {shot.description}
                </div>

                {variants.length > 1 && (
                  <div className="flex gap-1 mt-2 overflow-x-auto pb-1">
                    {variants.map((v: any) => (
                      <button
                        key={v.id}
                        title={`v${v.variantIndex} · ${v.status}`}
                        onClick={() =>
                          v.imageUrl && selectVariant.mutate({ id: v.id })
                        }
                        className={cn(
                          "relative w-12 h-12 rounded border-2 shrink-0 overflow-hidden bg-muted",
                          v.isSelected
                            ? "border-primary"
                            : "border-transparent hover:border-border",
                        )}
                      >
                        {v.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={v.imageUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Loader2 className="w-3 h-3 animate-spin m-auto mt-3.5 text-muted-foreground" />
                        )}
                        {v.isSelected && (
                          <Check className="absolute top-0 right-0 w-3 h-3 text-primary bg-white rounded-bl" />
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-3">
                  <button
                    disabled={gen.isPending}
                    onClick={() => gen.mutate(shot.id)}
                    className="inline-flex items-center gap-2 text-xs px-2 py-1 rounded-md border hover:bg-accent disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />{" "}
                    {variants.length ? "New variant" : "Generate"}
                  </button>
                  <button
                    onClick={() => setPreviewShotId(shot.id)}
                    className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
                    title="Preview compiled prompt"
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                  {variants.length > 0 && (
                    <span className="text-[11px] text-muted-foreground ml-auto">
                      {variants.length} variant{variants.length > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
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
