"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  aiProviders,
  api,
  scenes,
  shots,
  videos,
} from "../../../../../../lib/api";
import { Sparkles, Film, Loader2, AlertCircle, Layers } from "lucide-react";
import { toast } from "sonner";
import { JobStatusBadge } from "../../../../../../components/job-status-badge";

const HIGGSFIELD_PRESETS = [
  "bullet_time",
  "crash_zoom_in",
  "crash_zoom_out",
  "vertigo",
  "arc_left",
  "arc_right",
  "dolly_in",
  "dolly_out",
  "crane_up",
  "crane_down",
  "whip_pan",
  "fpv_drone",
  "orbit",
  "parallax",
  "snorricam",
  "dutch_in",
  "static",
];

export default function VideosPage() {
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
        s.videoClips?.some(
          (c: any) => c.status === "PENDING" || c.status === "RUNNING",
        ),
      );
      return anyRunning ? 3000 : false;
    },
  });
  const { data: sceneList } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenes.list(project.id),
    enabled: !!project?.id,
  });
  const { data: providers } = useQuery({
    queryKey: ["providers", "IMAGE_TO_VIDEO"],
    queryFn: () => aiProviders.list("IMAGE_TO_VIDEO"),
  });

  const [providerKey, setProviderKey] = useState("fal");
  const [modelKey, setModelKey] = useState("");
  const [duration, setDuration] = useState(5);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [cameraMovement, setCameraMovement] = useState("dolly_in");
  const [motionPrompt, setMotionPrompt] = useState("");

  const selectedProvider = providers?.find((p: any) => p.key === providerKey);
  useEffect(() => {
    if (selectedProvider && !modelKey)
      setModelKey(selectedProvider.models[0]?.modelKey || "");
  }, [providerKey, selectedProvider, modelKey]);

  const gen = useMutation({
    mutationFn: (shotId: string) =>
      videos.generate(project.id, {
        shotId,
        providerKey,
        modelKey: modelKey || undefined,
        durationSec: duration,
        aspectRatio,
        cameraMovement:
          providerKey === "higgsfield" ? cameraMovement : undefined,
        motionPrompt: motionPrompt || undefined,
      }),
    onSuccess: () => {
      toast.success("Video clip queued");
      qc.invalidateQueries({ queryKey: ["shots", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const stitch = useMutation({
    mutationFn: (sceneId: string) => videos.stitchScene(project.id, sceneId),
    onSuccess: () =>
      toast.success(
        "Scene previs stitch queued — check Media Library when done",
      ),
    onError: (e: any) => toast.error(e.message),
  });

  const shotsByScene = useMemo(() => {
    const map = new Map<string, any[]>();
    (shotList || []).forEach((s: any) => {
      if (!s.scene) return;
      const arr = map.get(s.scene.id) || [];
      arr.push(s);
      map.set(s.scene.id, arr);
    });
    return map;
  }, [shotList]);

  return (
    <div className="p-8 max-w-7xl">
      <h1 className="text-2xl font-semibold mb-1">AI Video</h1>
      <p className="text-sm text-muted-foreground mb-4">
        Animate selected storyboards into image-to-video clips per shot. Stitch
        a scene's clips into a single previs reel.
      </p>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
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
        <Field label="Model">
          <select
            value={modelKey}
            onChange={(e) => setModelKey(e.target.value)}
            className="w-full px-3 py-2 rounded-md border bg-background"
          >
            {selectedProvider?.models?.map((m: any) => (
              <option key={m.modelKey} value={m.modelKey}>
                {m.displayName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Duration (s)">
          <input
            type="number"
            min={2}
            max={30}
            value={duration}
            onChange={(e) => setDuration(parseInt(e.target.value))}
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </Field>
        <Field label="Aspect">
          <select
            value={aspectRatio}
            onChange={(e) => setAspectRatio(e.target.value)}
            className="w-full px-3 py-2 rounded-md border bg-background"
          >
            {["16:9", "2.39:1", "9:16", "1:1"].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        {providerKey === "higgsfield" && (
          <Field label="Camera preset">
            <select
              value={cameraMovement}
              onChange={(e) => setCameraMovement(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
            >
              {HIGGSFIELD_PRESETS.map((m) => (
                <option key={m} value={m}>
                  {m.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      <Field label="Motion prompt (override)">
        <input
          value={motionPrompt}
          onChange={(e) => setMotionPrompt(e.target.value)}
          placeholder="(optional) e.g. 'slow push-in, subject turns toward camera'"
          className="w-full px-3 py-2 rounded-md border bg-background mb-6"
        />
      </Field>

      <div className="space-y-6">
        {sceneList?.map((scene: any) => {
          const shotsForScene = shotsByScene.get(scene.id) || [];
          const successfulClips = shotsForScene
            .flatMap((s) => s.videoClips || [])
            .filter((c: any) => c.status === "SUCCEEDED");
          return (
            <div
              key={scene.id}
              className="border rounded-lg bg-card overflow-hidden"
            >
              <div className="px-4 py-3 border-b flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">
                    Scene {scene.sceneNumber}
                  </div>
                  <div className="font-medium">{scene.heading}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {shotsForScene.length} shots · {successfulClips.length}{" "}
                    clips ready
                  </div>
                </div>
                <button
                  disabled={successfulClips.length < 2 || stitch.isPending}
                  onClick={() => stitch.mutate(scene.id)}
                  className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-md border hover:bg-accent disabled:opacity-50"
                >
                  <Layers className="w-3 h-3" />
                  Stitch scene previs ({successfulClips.length})
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-3">
                {shotsForScene.map((shot: any) => {
                  const clip = shot.videoClips?.[0];
                  return (
                    <div
                      key={shot.id}
                      className="border rounded-lg overflow-hidden bg-background"
                    >
                      <div className="aspect-video bg-muted flex items-center justify-center relative">
                        {clip?.videoUrl ? (
                          <video
                            src={clip.videoUrl}
                            controls
                            className="w-full h-full"
                          />
                        ) : clip?.status === "PENDING" ||
                          clip?.status === "RUNNING" ? (
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <Loader2 className="w-6 h-6 animate-spin" />
                            <div className="text-xs">
                              {clip.status === "RUNNING"
                                ? "Rendering…"
                                : "Queued…"}
                            </div>
                          </div>
                        ) : clip?.status === "FAILED" ? (
                          <div className="flex flex-col items-center gap-2 text-rose-700 dark:text-rose-400 px-3 text-center">
                            <AlertCircle className="w-6 h-6" />
                            <div className="text-xs">
                              {clip.errorMessage || "Failed"}
                            </div>
                          </div>
                        ) : shot.storyboards?.[0]?.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={shot.storyboards[0].imageUrl}
                            className="w-full h-full object-cover opacity-50"
                            alt=""
                          />
                        ) : (
                          <Film className="w-8 h-8 text-muted-foreground" />
                        )}
                        {clip?.status && (
                          <JobStatusBadge
                            status={clip.status}
                            className="absolute top-2 right-2"
                          />
                        )}
                      </div>
                      <div className="p-3">
                        <div className="text-xs text-muted-foreground">
                          Shot {shot.shotNumber}
                        </div>
                        <div className="text-sm font-medium line-clamp-2 mt-0.5">
                          {shot.description}
                        </div>
                        <button
                          disabled={gen.isPending}
                          onClick={() => gen.mutate(shot.id)}
                          className="mt-3 inline-flex items-center gap-2 text-xs px-2 py-1 rounded-md border hover:bg-accent disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" /> Generate clip
                        </button>
                      </div>
                    </div>
                  );
                })}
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
