"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { projects } from "../../../../lib/api";

export default function NewProjectPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("SHORT_FILM");
  const [logline, setLogline] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-semibold mb-6">New project</h1>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const p = await projects.create({ title, type, logline });
            router.push(`/projects/${p.slug}`);
          } catch (e: any) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Title">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </Field>
        <Field label="Type">
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3 py-2 rounded-md border bg-background"
          >
            {[
              "FEATURE_FILM",
              "SHORT_FILM",
              "SERIES",
              "EPISODE",
              "MUSIC_VIDEO",
              "COMMERCIAL",
              "DOCUMENTARY",
              "WEB_SERIES",
              "REEL",
              "OTHER",
            ].map((t) => (
              <option key={t} value={t}>
                {t.replace("_", " ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Logline">
          <textarea
            value={logline}
            onChange={(e) => setLogline(e.target.value)}
            rows={3}
            placeholder="A one-sentence pitch…"
            className="w-full px-3 py-2 rounded-md border bg-background resize-y"
          />
        </Field>
        {err && (
          <div className="text-sm text-rose-700 dark:text-rose-400">{err}</div>
        )}
        <button
          disabled={busy}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Creating…" : "Create project"}
        </button>
      </form>
    </div>
  );
}

function Field({ label, children }: any) {
  return (
    <label className="block">
      <span className="block text-sm mb-1 text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
