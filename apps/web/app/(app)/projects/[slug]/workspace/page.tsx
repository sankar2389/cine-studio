"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import {
  Sparkles,
  Camera,
  Film,
  ImageIcon as ImageIconLucide,
  Music,
  FileText,
  Loader2,
  Check,
  Eye,
  RotateCcw,
  AlertCircle,
  PlayCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  aiProviders,
  api,
  audio,
  scenes as scenesApi,
  shots as shotsApi,
  storyboards as boardsApi,
  videos as videosApi,
} from "../../../../../lib/api";
import { JobStatusBadge } from "../../../../../components/job-status-badge";
import { CostPreflight } from "../../../../../components/cost-preflight";
import { cn } from "../../../../../lib/utils";

type Tab = "board" | "video" | "audio" | "prompt";

/**
 * Workspace — single-route three-pane editor.
 *
 *   ┌────────┬──────────┬───────────────────────────┐
 *   │ Scenes │  Shots   │   Detail (tabbed)         │
 *   │ (200)  │  (280)   │   Board / Video / Audio   │
 *   │        │          │   / Prompt                │
 *   └────────┴──────────┴───────────────────────────┘
 *
 * Selection state lives in URL query (?sceneId=&shotId=&tab=) so it survives
 * refresh and can be deep-linked. Inspired by moyin-creator's panels layout.
 */
export default function WorkspacePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();

  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: sceneList } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenesApi.list(project.id),
    enabled: !!project?.id,
  });

  const sceneId = sp.get("sceneId") || sceneList?.[0]?.id || "";
  const tab = (sp.get("tab") as Tab) || "board";

  const { data: shotList } = useQuery({
    queryKey: ["shots-scene", project?.id, sceneId],
    queryFn: () => shotsApi.list(project.id, sceneId),
    enabled: !!project?.id && !!sceneId,
    refetchInterval: (q) => {
      const list = (q.state.data as any[]) || [];
      const running = list.some(
        (s) =>
          s.storyboards?.some(
            (b: any) => b.status === "PENDING" || b.status === "RUNNING",
          ) ||
          s.videoClips?.some(
            (c: any) => c.status === "PENDING" || c.status === "RUNNING",
          ),
      );
      return running ? 3000 : false;
    },
  });

  const shotId = sp.get("shotId") || shotList?.[0]?.id || "";
  const currentShot = shotList?.find((s: any) => s.id === shotId);

  function setQuery(
    next: Partial<{ sceneId: string; shotId: string; tab: Tab }>,
  ) {
    const params = new URLSearchParams(sp.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  // First-time defaults: pick the first scene & shot if URL is empty
  useEffect(() => {
    if (!sp.get("sceneId") && sceneList?.[0]?.id) {
      setQuery({ sceneId: sceneList[0].id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneList]);

  useEffect(() => {
    if (sceneId && !sp.get("shotId") && shotList?.[0]?.id) {
      setQuery({ shotId: shotList[0].id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneId, shotList]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Header */}
      <div className="px-4 py-2 border-b flex items-center justify-between shrink-0">
        <div>
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
            Workspace
          </div>
          <div className="font-medium">{project?.title ?? "…"}</div>
        </div>
        <div className="text-xs text-muted-foreground">
          {sceneList?.length ?? 0} scenes · {shotList?.length ?? 0} shots in
          current scene
        </div>
      </div>

      <PanelGroup direction="horizontal" className="flex-1 min-h-0">
        {/* === Scenes pane === */}
        <Panel defaultSize={15} minSize={10} maxSize={25}>
          <ScenesPane
            scenes={sceneList ?? []}
            selectedId={sceneId}
            onSelect={(id) => setQuery({ sceneId: id, shotId: "" })}
          />
        </Panel>
        <ResizeHandle />

        {/* === Shots pane === */}
        <Panel defaultSize={22} minSize={15} maxSize={35}>
          <ShotsPane
            shots={shotList ?? []}
            selectedId={shotId}
            sceneId={sceneId}
            projectId={project?.id}
            onSelect={(id) => setQuery({ shotId: id })}
          />
        </Panel>
        <ResizeHandle />

        {/* === Detail pane === */}
        <Panel defaultSize={63} minSize={40}>
          <DetailPane
            project={project}
            shot={currentShot}
            tab={tab}
            onTabChange={(t) => setQuery({ tab: t })}
          />
        </Panel>
      </PanelGroup>
    </div>
  );
}

// ============== Resize handle ==============
function ResizeHandle() {
  return (
    <PanelResizeHandle className="w-1 bg-border hover:bg-primary/30 transition-colors" />
  );
}

// ============== Scenes pane ==============
function ScenesPane({ scenes, selectedId, onSelect }: any) {
  return (
    <div className="h-full flex flex-col bg-card">
      <div className="px-3 py-2 border-b text-[11px] uppercase tracking-wider text-muted-foreground shrink-0">
        Scenes ({scenes.length})
      </div>
      <div className="flex-1 overflow-y-auto">
        {scenes.map((s: any) => (
          <button
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={cn(
              "w-full text-left px-3 py-2 border-b text-xs hover:bg-accent/50 transition-colors",
              selectedId === s.id && "bg-accent",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{s.sceneNumber}</span>
              <span className="text-[10px] text-muted-foreground">
                {s._count?.shots ?? 0} shots
              </span>
            </div>
            <div className="text-muted-foreground truncate mt-0.5">
              {s.heading}
            </div>
          </button>
        ))}
        {scenes.length === 0 && (
          <div className="p-4 text-xs text-muted-foreground text-center">
            No scenes yet — upload a screenplay first.
          </div>
        )}
      </div>
    </div>
  );
}

// ============== Shots pane ==============
function ShotsPane({ shots, selectedId, sceneId, projectId, onSelect }: any) {
  const qc = useQueryClient();
  const gen = useMutation({
    mutationFn: () => shotsApi.generate(projectId, sceneId),
    onSuccess: () => {
      toast.success("Shots generated");
      qc.invalidateQueries({ queryKey: ["shots-scene", projectId, sceneId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="h-full flex flex-col bg-card">
      <div className="px-3 py-2 border-b shrink-0 flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Shots
        </div>
        {sceneId && (
          <button
            onClick={() => gen.mutate()}
            disabled={gen.isPending}
            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border hover:bg-accent disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3" />{" "}
            {shots.length ? "Re-gen" : "Generate"}
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        {shots.map((s: any) => {
          const board =
            s.storyboards?.find((b: any) => b.isSelected) || s.storyboards?.[0];
          const clip =
            s.videoClips?.find((c: any) => c.isSelected) || s.videoClips?.[0];
          return (
            <button
              key={s.id}
              onClick={() => onSelect(s.id)}
              className={cn(
                "w-full text-left px-3 py-2 border-b text-xs hover:bg-accent/50 transition-colors flex gap-2",
                selectedId === s.id && "bg-accent",
              )}
            >
              <div className="w-16 h-9 bg-muted rounded shrink-0 overflow-hidden flex items-center justify-center">
                {board?.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={board.imageUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-3 h-3 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="font-medium">{s.shotNumber}</span>
                  <span className="text-[10px] text-muted-foreground">·</span>
                  <span className="text-[10px] text-muted-foreground">
                    {s.type.replace(/_/g, " ").toLowerCase()}
                  </span>
                </div>
                <div className="text-muted-foreground truncate">
                  {s.description}
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  {board?.status && <JobStatusBadge status={board.status} />}
                  {clip?.status && (
                    <span className="text-[10px] text-muted-foreground">
                      → {clip.status}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
        {shots.length === 0 && (
          <div className="p-4 text-xs text-muted-foreground text-center">
            {sceneId
              ? "No shots yet — click Generate above."
              : "Pick a scene to see shots."}
          </div>
        )}
      </div>
    </div>
  );
}

// ============== Detail pane ==============
function DetailPane({ project, shot, tab, onTabChange }: any) {
  if (!shot) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground text-sm bg-background">
        Pick a shot in the left pane.
      </div>
    );
  }
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="px-4 py-2 border-b shrink-0 flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-[11px] text-muted-foreground">
            Shot {shot.shotNumber}
          </div>
          <div className="font-medium truncate">{shot.description}</div>
        </div>
        <div className="flex gap-1 shrink-0">
          {(["board", "video", "audio", "prompt"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => onTabChange(t)}
              className={cn(
                "px-3 py-1 text-xs rounded-md border",
                tab === t
                  ? "bg-primary text-primary-foreground border-primary"
                  : "hover:bg-accent",
              )}
            >
              {tabLabel(t)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {tab === "board" && <BoardTab project={project} shot={shot} />}
        {tab === "video" && <VideoTab project={project} shot={shot} />}
        {tab === "audio" && <AudioTab project={project} shot={shot} />}
        {tab === "prompt" && <PromptTab project={project} shot={shot} />}
      </div>
    </div>
  );
}

function tabLabel(t: Tab) {
  return t === "board"
    ? "Board"
    : t === "video"
      ? "Video"
      : t === "audio"
        ? "Audio"
        : "Prompt";
}

// ============== Board tab ==============
function BoardTab({ project, shot }: any) {
  const qc = useQueryClient();
  const variants = (shot.storyboards ?? []) as any[];
  const selected =
    variants.find((v) => v.isSelected) ?? variants[variants.length - 1];

  const { data: providers } = useQuery({
    queryKey: ["providers", "IMAGE"],
    queryFn: () => aiProviders.list("IMAGE"),
  });
  const [providerKey, setProviderKey] = useState("fal");
  const [modelKey, setModelKey] = useState("fal-ai/flux-pro/v1.1");
  const [numVariants, setNumVariants] = useState(1);

  const gen = useMutation({
    mutationFn: () =>
      boardsApi.generate(project.id, {
        shotId: shot.id,
        providerKey,
        modelKey,
        numVariants,
      }),
    onSuccess: () => {
      toast.success(
        numVariants > 1 ? `${numVariants} variants queued` : "Board queued",
      );
      qc.invalidateQueries({
        queryKey: ["shots-scene", project.id, shot.sceneId],
      });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const select = useMutation({
    mutationFn: (id: string) => boardsApi.select(project.id, id),
    onSuccess: () =>
      qc.invalidateQueries({
        queryKey: ["shots-scene", project.id, shot.sceneId],
      }),
  });

  return (
    <div className="space-y-4">
      <div className="aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center relative max-w-3xl mx-auto">
        {selected?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selected.imageUrl}
            alt=""
            className="w-full h-full object-contain"
          />
        ) : selected?.status === "PENDING" || selected?.status === "RUNNING" ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin" />
            <div className="text-xs">
              {selected.status === "RUNNING" ? "Generating…" : "Queued…"}
            </div>
          </div>
        ) : selected?.status === "FAILED" ? (
          <div className="flex flex-col items-center gap-2 text-rose-700 dark:text-rose-400 px-6 text-center">
            <AlertCircle className="w-8 h-8" />
            <div className="text-xs">{selected.errorMessage}</div>
          </div>
        ) : (
          <ImageIconLucide className="w-12 h-12 text-muted-foreground" />
        )}
      </div>

      {variants.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 max-w-3xl mx-auto">
          {variants.map((v: any) => (
            <button
              key={v.id}
              onClick={() => v.imageUrl && select.mutate(v.id)}
              className={cn(
                "relative w-20 h-12 rounded border-2 shrink-0 overflow-hidden bg-muted",
                v.isSelected
                  ? "border-primary"
                  : "border-transparent hover:border-border",
              )}
              title={`v${v.variantIndex} · ${v.status}`}
            >
              {v.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={v.imageUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <Loader2 className="w-3 h-3 animate-spin m-auto mt-4 text-muted-foreground" />
              )}
              {v.isSelected && (
                <Check className="absolute top-0 right-0 w-3 h-3 text-primary bg-white rounded-bl" />
              )}
            </button>
          ))}
        </div>
      )}

      <div className="border rounded-lg bg-card p-3 max-w-3xl mx-auto">
        <div className="grid grid-cols-3 gap-2 mb-2">
          <select
            value={providerKey}
            onChange={(e) => setProviderKey(e.target.value)}
            className="px-2 py-1 rounded border bg-background text-xs"
          >
            {providers?.map((p: any) => (
              <option key={p.key} value={p.key}>
                {p.displayName}
                {!p.isConfigured ? " ✗" : ""}
              </option>
            ))}
          </select>
          <select
            value={modelKey}
            onChange={(e) => setModelKey(e.target.value)}
            className="px-2 py-1 rounded border bg-background text-xs"
          >
            {providers
              ?.find((p: any) => p.key === providerKey)
              ?.models?.map((m: any) => (
                <option key={m.modelKey} value={m.modelKey}>
                  {m.displayName}
                </option>
              ))}
          </select>
          <input
            type="number"
            min={1}
            max={6}
            value={numVariants}
            onChange={(e) => setNumVariants(parseInt(e.target.value) || 1)}
            className="px-2 py-1 rounded border bg-background text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => gen.mutate()}
            disabled={gen.isPending}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3" />{" "}
            {variants.length ? "New variant" : "Generate"}
          </button>
          <CostPreflight
            providerKey={providerKey}
            modelKey={modelKey}
            numImages={1}
            numVariants={numVariants}
          />
        </div>
      </div>
    </div>
  );
}

// ============== Video tab ==============
function VideoTab({ project, shot }: any) {
  const qc = useQueryClient();
  const clips = (shot.videoClips ?? []) as any[];
  const selected = clips.find((c) => c.isSelected) ?? clips[0];

  const { data: providers } = useQuery({
    queryKey: ["providers", "IMAGE_TO_VIDEO"],
    queryFn: () => aiProviders.list("IMAGE_TO_VIDEO"),
  });
  const [providerKey, setProviderKey] = useState("fal");
  const [modelKey, setModelKey] = useState(
    "fal-ai/kling-video/v2/master/image-to-video",
  );
  const [durationSec, setDurationSec] = useState(5);
  const [cameraMovement, setCameraMovement] = useState("dolly_in");

  const gen = useMutation({
    mutationFn: () =>
      videosApi.generate(project.id, {
        shotId: shot.id,
        providerKey,
        modelKey,
        durationSec,
        cameraMovement:
          providerKey === "higgsfield" ? cameraMovement : undefined,
      }),
    onSuccess: () => {
      toast.success("Clip queued");
      qc.invalidateQueries({
        queryKey: ["shots-scene", project.id, shot.sceneId],
      });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center max-w-3xl mx-auto">
        {selected?.videoUrl ? (
          <video src={selected.videoUrl} controls className="w-full h-full" />
        ) : selected?.status === "PENDING" || selected?.status === "RUNNING" ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin" />
            <div className="text-xs">
              {selected.status === "RUNNING" ? "Rendering…" : "Queued…"}
            </div>
          </div>
        ) : shot.storyboards?.[0]?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={
              shot.storyboards.find((b: any) => b.isSelected)?.imageUrl ??
              shot.storyboards[0].imageUrl
            }
            className="w-full h-full object-cover opacity-50"
            alt=""
          />
        ) : (
          <Film className="w-12 h-12 text-muted-foreground" />
        )}
      </div>

      <div className="border rounded-lg bg-card p-3 max-w-3xl mx-auto">
        <div className="grid grid-cols-4 gap-2 mb-2">
          <select
            value={providerKey}
            onChange={(e) => setProviderKey(e.target.value)}
            className="px-2 py-1 rounded border bg-background text-xs"
          >
            {providers?.map((p: any) => (
              <option key={p.key} value={p.key}>
                {p.displayName}
                {!p.isConfigured ? " ✗" : ""}
              </option>
            ))}
          </select>
          <select
            value={modelKey}
            onChange={(e) => setModelKey(e.target.value)}
            className="px-2 py-1 rounded border bg-background text-xs"
          >
            {providers
              ?.find((p: any) => p.key === providerKey)
              ?.models?.map((m: any) => (
                <option key={m.modelKey} value={m.modelKey}>
                  {m.displayName}
                </option>
              ))}
          </select>
          <input
            type="number"
            min={2}
            max={30}
            value={durationSec}
            onChange={(e) => setDurationSec(parseInt(e.target.value) || 5)}
            className="px-2 py-1 rounded border bg-background text-xs"
            placeholder="duration s"
          />
          {providerKey === "higgsfield" && (
            <select
              value={cameraMovement}
              onChange={(e) => setCameraMovement(e.target.value)}
              className="px-2 py-1 rounded border bg-background text-xs"
            >
              {[
                "bullet_time",
                "crash_zoom_in",
                "vertigo",
                "dolly_in",
                "dolly_out",
                "orbit",
                "arc_left",
                "arc_right",
                "crane_up",
                "crane_down",
                "whip_pan",
                "fpv_drone",
                "static",
              ].map((m) => (
                <option key={m} value={m}>
                  {m.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => gen.mutate()}
            disabled={gen.isPending || !shot.storyboards?.length}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs disabled:opacity-50"
            title={!shot.storyboards?.length ? "Generate a board first" : ""}
          >
            <Sparkles className="w-3 h-3" /> Generate clip
          </button>
          <CostPreflight
            providerKey={providerKey}
            modelKey={modelKey}
            durationSec={durationSec}
          />
        </div>
      </div>
    </div>
  );
}

// ============== Audio tab ==============
function AudioTab({ project, shot }: any) {
  const qc = useQueryClient();
  const { data: clips } = useQuery({
    queryKey: ["audio-shot", project.id, shot.id],
    queryFn: async () => {
      const all = await audio.list(project.id);
      return all.filter((c: any) => c.shotId === shot.id);
    },
    enabled: !!project?.id,
    refetchInterval: (q) => {
      const list = (q.state.data as any[]) || [];
      return list.some((c) => c.status === "PENDING" || c.status === "RUNNING")
        ? 3000
        : false;
    },
  });
  const { data: voices } = useQuery({
    queryKey: ["elevenlabs-voices", project.id],
    queryFn: () => audio.voices(project.id),
    enabled: !!project?.id,
  });

  const [kind, setKind] = useState<"DIALOGUE" | "VOICEOVER" | "SFX">(
    "DIALOGUE",
  );
  const [text, setText] = useState("");
  const [voiceId, setVoiceId] = useState("");

  const gen = useMutation({
    mutationFn: () =>
      audio.generate(project.id, {
        kind,
        text,
        voiceId,
        providerKey: "elevenlabs",
        modelKey: "eleven_multilingual_v2",
        shotId: shot.id,
      }),
    onSuccess: () => {
      toast.success(`${kind} queued`);
      qc.invalidateQueries({ queryKey: ["audio-shot", project.id, shot.id] });
      setText("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className="border rounded-lg bg-card p-3">
        <div className="flex gap-1 mb-3">
          {(["DIALOGUE", "VOICEOVER", "SFX"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={cn(
                "px-2 py-1 rounded text-xs border",
                kind === k
                  ? "bg-primary text-primary-foreground border-primary"
                  : "hover:bg-accent",
              )}
            >
              {k}
            </button>
          ))}
          {kind !== "SFX" && (
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="px-2 py-1 rounded border bg-background text-xs ml-auto"
            >
              <option value="">— voice —</option>
              {voices?.map((v: any) => (
                <option key={v.voice_id} value={v.voice_id}>
                  {v.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder={
            kind === "DIALOGUE"
              ? '"Did you ever wonder if any of this matters?"'
              : kind === "SFX"
                ? "glass shattering, indoor reverb"
                : "narration line…"
          }
          className="w-full px-2 py-1 rounded border bg-background text-sm"
        />
        <div className="flex items-center gap-2 mt-2">
          <button
            onClick={() => gen.mutate()}
            disabled={gen.isPending || !text || (kind !== "SFX" && !voiceId)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3" /> Generate
          </button>
          <CostPreflight
            providerKey="elevenlabs"
            modelKey="eleven_multilingual_v2"
            textChars={text.length}
          />
        </div>
      </div>

      <div className="space-y-2">
        {clips?.map((c: any) => (
          <div key={c.id} className="border rounded-lg bg-card p-3">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground mb-1">
              <span className="px-1.5 py-0.5 rounded bg-accent">{c.kind}</span>
              <span>v{c.variantIndex}</span>
              <JobStatusBadge status={c.status} />
              {c.isSelected && <Check className="w-3 h-3 text-primary" />}
            </div>
            <div className="text-sm line-clamp-1">{c.text || c.prompt}</div>
            {c.audioUrl && (
              <audio
                src={c.audioUrl}
                controls
                className="mt-2 w-full max-w-md h-8"
              />
            )}
          </div>
        ))}
        {(!clips || clips.length === 0) && (
          <div className="text-xs text-muted-foreground text-center p-4">
            No audio for this shot yet.
          </div>
        )}
      </div>
    </div>
  );
}

// ============== Prompt tab ==============
function PromptTab({ project, shot }: any) {
  const { data: preview, isLoading } = useQuery({
    queryKey: ["prompt-preview", project?.id, shot?.id],
    queryFn: () => boardsApi.preview(project.id, shot.id),
    enabled: !!project?.id && !!shot?.id,
  });

  if (isLoading)
    return <div className="text-sm text-muted-foreground">Compiling…</div>;
  if (!preview) return null;

  return (
    <div className="space-y-3 max-w-3xl mx-auto">
      <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
        Layered prompt (compiler output)
      </div>
      <div className="grid grid-cols-5 gap-2">
        {Object.entries(preview.layers).map(([k, v]) => (
          <div key={k} className="border rounded-lg p-2 bg-card">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {k}
            </div>
            <div className="mt-1 text-xs text-foreground/90">
              {String(v) || "—"}
            </div>
          </div>
        ))}
      </div>
      <div>
        <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
          Final prompt
        </div>
        <div className="font-mono text-xs p-3 bg-card border rounded-lg">
          {preview.finalPrompt}
        </div>
      </div>
      {preview.referenceUrls.length > 0 && (
        <div>
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
            References ({preview.referenceUrls.length})
          </div>
          <div className="flex gap-2">
            {preview.referenceUrls.map((u: string) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={u}
                src={u}
                alt="ref"
                className="w-20 h-20 object-cover rounded border"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
