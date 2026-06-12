"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  api,
  breakdown,
  characters as charactersApi,
} from "../../../../../lib/api";
import { Sparkles, BookOpen, X } from "lucide-react";
import { toast } from "sonner";
import { FileUpload } from "../../../../../components/file-upload";

export default function BreakdownPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data, isLoading } = useQuery({
    queryKey: ["breakdown", project?.id],
    queryFn: () => breakdown.get(project.id),
    enabled: !!project?.id,
  });
  const { data: voices } = useQuery({
    queryKey: ["elevenlabs-voices", project?.id],
    queryFn: () =>
      api<any[]>(`/projects/${project.id}/audio/voices/elevenlabs`),
    enabled: !!project?.id,
  });

  const [bibleCharId, setBibleCharId] = useState<string | null>(null);
  const editingChar = data?.characters?.find((c: any) => c.id === bibleCharId);

  const run = useMutation({
    mutationFn: () => breakdown.extract(project.id),
    onSuccess: () => {
      toast.success("Breakdown extracted");
      qc.invalidateQueries({ queryKey: ["breakdown", project?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Breakdown</h1>
          <p className="text-sm text-muted-foreground">
            AI extracts characters, props, locations and more. Edit each
            character's Bible for shot consistency.
          </p>
        </div>
        <button
          disabled={run.isPending}
          onClick={() => run.mutate()}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          {run.isPending ? "Extracting…" : "Run AI extraction"}
        </button>
      </div>

      {isLoading && <div className="text-muted-foreground">Loading…</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title={`Characters (${data?.characters?.length ?? 0})`}>
          {data?.characters?.map((c: any) => (
            <CharacterRow
              key={c.id}
              character={c}
              onEdit={() => setBibleCharId(c.id)}
            />
          ))}
        </Section>

        <Section title={`Elements (${data?.elements?.length ?? 0})`}>
          {data?.elements?.map((e: any) => (
            <div
              key={e.id}
              className="px-4 py-2 flex items-center justify-between gap-3 text-sm"
            >
              <div className="min-w-0">
                <div className="font-medium truncate">{e.name}</div>
                {e.description && (
                  <div className="text-xs text-muted-foreground truncate">
                    {e.description}
                  </div>
                )}
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                {e.category}
              </span>
            </div>
          ))}
        </Section>
      </div>

      {editingChar && project && (
        <BibleEditor
          character={editingChar}
          voices={voices ?? []}
          projectId={project.id}
          onClose={() => setBibleCharId(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["breakdown", project.id] });
            setBibleCharId(null);
          }}
        />
      )}
    </div>
  );
}

function Section({ title, children }: any) {
  return (
    <div className="border rounded-lg bg-card">
      <div className="px-4 py-2 border-b font-medium">{title}</div>
      <div className="divide-y max-h-[70vh] overflow-y-auto">{children}</div>
    </div>
  );
}

function CharacterRow({ character, onEdit }: any) {
  const bible = character.visualIdentity || {};
  const hasBible = !!bible.face?.description || !!bible.wardrobe?.description;
  return (
    <div className="px-4 py-2 flex items-center justify-between gap-3 text-sm">
      <div className="min-w-0 flex-1">
        <div className="font-medium truncate">{character.name}</div>
        <div className="text-xs text-muted-foreground truncate">
          {hasBible
            ? [bible.face?.description, bible.wardrobe?.description]
                .filter(Boolean)
                .join(" · ")
            : (character.description ?? "no bible yet")}
        </div>
      </div>
      {hasBible && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
          BIBLE
        </span>
      )}
      <button
        onClick={onEdit}
        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-accent"
      >
        <BookOpen className="w-3 h-3" /> Bible
      </button>
    </div>
  );
}

function BibleEditor({ character, voices, projectId, onClose, onSaved }: any) {
  const initial = character.visualIdentity || {};
  const [face, setFace] = useState(initial.face?.description ?? "");
  const [wardrobe, setWardrobe] = useState(initial.wardrobe?.description ?? "");
  const [props, setProps] = useState((initial.props?.items ?? []).join(", "));
  const [lighting, setLighting] = useState(initial.lighting?.description ?? "");
  const [styleDesc, setStyleDesc] = useState(initial.style?.description ?? "");
  const [faceRef, setFaceRef] = useState<string | null>(
    initial.face?.refUrls?.[0] ?? character.visualRefUrl ?? null,
  );
  const [wardrobeRef, setWardrobeRef] = useState<string | null>(
    initial.wardrobe?.refUrls?.[0] ?? null,
  );
  const [styleRef, setStyleRef] = useState<string | null>(
    initial.style?.refUrls?.[0] ?? null,
  );
  const [voiceId, setVoiceId] = useState(
    initial.voice?.voiceId ?? character.voiceId ?? "",
  );

  const save = useMutation({
    mutationFn: () =>
      charactersApi.putBible(projectId, character.id, {
        face: {
          description: face || undefined,
          refUrls: faceRef ? [faceRef] : [],
        },
        wardrobe: {
          description: wardrobe || undefined,
          refUrls: wardrobeRef ? [wardrobeRef] : [],
        },
        props: {
          items: props
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
        lighting: { description: lighting || undefined },
        style: {
          description: styleDesc || undefined,
          refUrls: styleRef ? [styleRef] : [],
        },
        voice: voiceId ? { providerKey: "elevenlabs", voiceId } : undefined,
      }),
    onSuccess: async () => {
      // Also write voiceId/voiceProvider to the top-level column for AudioService
      if (voiceId) {
        await charactersApi.update(projectId, character.id, {
          voiceId,
          voiceProvider: "elevenlabs",
        });
      }
      toast.success("Bible saved");
      onSaved();
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground">Character Bible</div>
            <div className="font-semibold">{character.name}</div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <Field label="Face description">
            <input
              value={face}
              onChange={(e) => setFace(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
              placeholder="Mid-30s, athletic, short black bob, freckles"
            />
          </Field>
          <Field label="Wardrobe">
            <input
              value={wardrobe}
              onChange={(e) => setWardrobe(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
              placeholder="Olive trench coat over white tee, dark jeans"
            />
          </Field>
          <Field label="Props (comma-separated)">
            <input
              value={props}
              onChange={(e) => setProps(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
              placeholder="leather satchel, vintage Pentax"
            />
          </Field>
          <Field label="Lighting">
            <input
              value={lighting}
              onChange={(e) => setLighting(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
              placeholder="Warm golden hour key, soft fill"
            />
          </Field>
          <Field label="Style DNA">
            <input
              value={styleDesc}
              onChange={(e) => setStyleDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
              placeholder="Wes Anderson symmetry, muted pastels"
            />
          </Field>

          <div className="grid grid-cols-3 gap-3">
            <FileUpload
              value={faceRef ?? undefined}
              onChange={setFaceRef}
              projectId={projectId}
              kind="CHARACTER_REFERENCE"
              label="Face ref"
            />
            <FileUpload
              value={wardrobeRef ?? undefined}
              onChange={setWardrobeRef}
              projectId={projectId}
              kind="CHARACTER_REFERENCE"
              label="Wardrobe ref"
            />
            <FileUpload
              value={styleRef ?? undefined}
              onChange={setStyleRef}
              projectId={projectId}
              kind="STYLE_REFERENCE"
              label="Style ref"
            />
          </div>

          <Field label="Voice (ElevenLabs)">
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="w-full px-3 py-2 rounded-md border bg-background"
            >
              <option value="">—</option>
              {voices.map((v: any) => (
                <option key={v.voice_id} value={v.voice_id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="px-4 py-3 border-t flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-md border text-sm"
          >
            Cancel
          </button>
          <button
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
          >
            {save.isPending ? "Saving…" : "Save bible"}
          </button>
        </div>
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
