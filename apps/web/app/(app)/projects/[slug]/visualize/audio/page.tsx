"use client";

import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  aiProviders,
  api,
  audio,
  characters as charactersApi,
  scenes as scenesApi,
  shots as shotsApi,
} from "../../../../../../lib/api";
import {
  Sparkles,
  Music,
  Loader2,
  AlertCircle,
  Check,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { JobStatusBadge } from "../../../../../../components/job-status-badge";
import { CostPreflight } from "../../../../../../components/cost-preflight";
import { cn } from "../../../../../../lib/utils";

const KINDS = [
  { key: "VOICEOVER", label: "Voiceover" },
  { key: "DIALOGUE", label: "Dialogue" },
  { key: "MUSIC", label: "Music" },
  { key: "SFX", label: "SFX" },
  { key: "AMBIENT", label: "Ambient" },
] as const;

type AudioKindKey = (typeof KINDS)[number]["key"];

export default function AudioPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: clips } = useQuery({
    queryKey: ["audio", project?.id],
    queryFn: () => audio.list(project.id),
    enabled: !!project?.id,
    refetchInterval: (q) => {
      const list = (q.state.data as any[]) || [];
      return list.some((c) => c.status === "PENDING" || c.status === "RUNNING")
        ? 3000
        : false;
    },
  });
  const { data: ttsProviders } = useQuery({
    queryKey: ["providers", "TTS"],
    queryFn: () => aiProviders.list("TTS"),
  });
  const { data: musicProviders } = useQuery({
    queryKey: ["providers", "MUSIC"],
    queryFn: () => aiProviders.list("MUSIC"),
  });
  const { data: scenes } = useQuery({
    queryKey: ["scenes", project?.id],
    queryFn: () => scenesApi.list(project.id),
    enabled: !!project?.id,
  });
  const { data: characterList } = useQuery({
    queryKey: ["characters", project?.id],
    queryFn: () => charactersApi.list(project.id),
    enabled: !!project?.id,
  });
  const { data: voices } = useQuery({
    queryKey: ["elevenlabs-voices", project?.id],
    queryFn: () => audio.voices(project.id),
    enabled: !!project?.id,
  });

  const [kind, setKind] = useState<AudioKindKey>("VOICEOVER");
  const [text, setText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [voiceId, setVoiceId] = useState<string>("");
  const [characterId, setCharacterId] = useState<string>("");
  const [sceneId, setSceneId] = useState<string>("");
  const [providerKey, setProviderKey] = useState("elevenlabs");
  const [modelKey, setModelKey] = useState("eleven_multilingual_v2");
  const [durationSec, setDurationSec] = useState(15);

  const isMusic = kind === "MUSIC" || kind === "SFX" || kind === "AMBIENT";
  const providers = isMusic ? musicProviders : ttsProviders;
  useEffect(() => {
    if (isMusic) {
      setProviderKey("suno");
      setModelKey("chirp-v4");
    } else {
      setProviderKey("elevenlabs");
      setModelKey("eleven_multilingual_v2");
    }
  }, [isMusic]);

  const selectedProvider = providers?.find((p: any) => p.key === providerKey);

  const gen = useMutation({
    mutationFn: () =>
      audio.generate(project.id, {
        kind,
        text: isMusic ? undefined : text,
        prompt: isMusic ? prompt : undefined,
        providerKey,
        modelKey,
        voiceId: voiceId || undefined,
        characterId: characterId || undefined,
        sceneId: sceneId || undefined,
        durationSec: isMusic ? durationSec : undefined,
      }),
    onSuccess: () => {
      toast.success(`${kind} clip queued`);
      qc.invalidateQueries({ queryKey: ["audio", project?.id] });
      setText("");
      setPrompt("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const select = useMutation({
    mutationFn: (id: string) => audio.select(project.id, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["audio", project?.id] }),
  });

  const clipsByKind = useMemo(() => {
    const m = new Map<string, any[]>();
    (clips ?? []).forEach((c: any) => {
      const arr = m.get(c.kind) ?? [];
      arr.push(c);
      m.set(c.kind, arr);
    });
    return m;
  }, [clips]);

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
        <Music className="w-5 h-5" /> Sound stage
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Voiceover &amp; dialogue via ElevenLabs · music via Suno/Mubert · SFX
        &amp; ambient via fal/Replicate (wire keys in <code>.env</code>).
      </p>

      <div className="border rounded-lg bg-card p-4 mb-6">
        <div className="flex flex-wrap gap-2 mb-3">
          {KINDS.map((k) => (
            <button
              key={k.key}
              onClick={() => setKind(k.key)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs border",
                kind === k.key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "hover:bg-accent",
              )}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <Field label="Provider">
            <select
              value={providerKey}
              onChange={(e) => setProviderKey(e.target.value)}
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
          {!isMusic && (
            <Field label="Voice">
              <select
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                className="w-full px-3 py-2 rounded-md border bg-background"
              >
                <option value="">— pick a voice —</option>
                {voices?.map((v: any) => (
                  <option key={v.voice_id} value={v.voice_id}>
                    {v.name}
                    {v.category ? ` (${v.category})` : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {isMusic && (
            <Field label="Duration (s)">
              <input
                type="number"
                min={3}
                max={240}
                value={durationSec}
                onChange={(e) => setDurationSec(parseInt(e.target.value) || 15)}
                className="w-full px-3 py-2 rounded-md border bg-background"
              />
            </Field>
          )}
          {!isMusic && (
            <Field label="Character (optional)">
              <select
                value={characterId}
                onChange={(e) => setCharacterId(e.target.value)}
                className="w-full px-3 py-2 rounded-md border bg-background"
              >
                <option value="">—</option>
                {characterList?.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Scene (optional)">
            <select
              value={sceneId}
              onChange={(e) => setSceneId(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
            >
              <option value="">—</option>
              {scenes?.map((s: any) => (
                <option key={s.id} value={s.id}>
                  Scene {s.sceneNumber}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {isMusic ? (
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Describe the music: e.g. 'pensive piano with subtle strings, 70 BPM, sparse'"
            className="w-full px-3 py-2 rounded-md border bg-background font-mono text-sm"
          />
        ) : (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder={
              kind === "DIALOGUE"
                ? '"I never thought it would end like this."'
                : "Narration text for voiceover..."
            }
            className="w-full px-3 py-2 rounded-md border bg-background text-sm"
          />
        )}

        <div className="flex items-center gap-3 mt-3">
          <button
            disabled={
              gen.isPending || (!text && !prompt) || (!isMusic && !voiceId)
            }
            onClick={() => gen.mutate()}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {gen.isPending ? "Generating…" : `Generate ${kind.toLowerCase()}`}
          </button>
          <CostPreflight
            providerKey={providerKey}
            modelKey={modelKey}
            textChars={isMusic ? undefined : text.length}
            durationSec={isMusic ? durationSec : undefined}
          />
        </div>
      </div>

      <div className="space-y-6">
        {KINDS.map((k) => {
          const list = clipsByKind.get(k.key) ?? [];
          if (!list.length) return null;
          return (
            <div key={k.key}>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
                {k.label} ({list.length})
              </div>
              <div className="space-y-2">
                {list.map((c: any) => (
                  <div key={c.id} className="border rounded-lg bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          {c.character?.name && (
                            <span className="px-1.5 py-0.5 rounded bg-accent">
                              {c.character.name}
                            </span>
                          )}
                          <span>v{c.variantIndex}</span>
                          {c.isSelected && (
                            <Check className="w-3 h-3 text-primary" />
                          )}
                          <JobStatusBadge status={c.status} />
                        </div>
                        <div className="text-sm mt-1 line-clamp-2">
                          {c.text || c.prompt}
                        </div>
                        {c.audioUrl ? (
                          <audio
                            src={c.audioUrl}
                            controls
                            className="mt-2 w-full max-w-md h-8"
                          />
                        ) : c.status === "FAILED" ? (
                          <div className="flex items-center gap-1 text-xs text-rose-700 dark:text-rose-400 mt-2">
                            <AlertCircle className="w-3 h-3" /> {c.errorMessage}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                            <Loader2 className="w-3 h-3 animate-spin" />{" "}
                            generating…
                          </div>
                        )}
                      </div>
                      {c.audioUrl && !c.isSelected && (
                        <button
                          onClick={() => select.mutate(c.id)}
                          className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
                        >
                          <Volume2 className="w-3 h-3" /> Use
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {(!clips || clips.length === 0) && (
          <div className="text-sm text-muted-foreground border-dashed border rounded-lg p-8 text-center">
            No audio yet. Pick a kind above, type something, and hit Generate.
          </div>
        )}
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
