"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, locations } from "../../../../../../lib/api";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function LocationsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["locations", project?.id],
    queryFn: () => locations.list(project.id),
    enabled: !!project?.id,
  });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    notes: "",
  });

  const create = useMutation({
    mutationFn: () => locations.create(project.id, form),
    onSuccess: () => {
      toast.success("Location added");
      qc.invalidateQueries({ queryKey: ["locations", project.id] });
      setShowForm(false);
      setForm({
        name: "",
        address: "",
        city: "",
        state: "",
        country: "India",
        notes: "",
      });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => locations.remove(project.id, id),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["locations", project.id] });
    },
  });

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <MapPin className="w-5 h-5" /> Locations ({list?.length ?? 0})
        </h1>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm"
        >
          <Plus className="w-4 h-4" /> Add location
        </button>
      </div>

      {showForm && (
        <div className="border rounded-lg p-4 bg-card mb-4 space-y-2">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Name (e.g. Suruli Falls)"
            className="w-full px-2 py-1 rounded border bg-background text-sm"
          />
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Address"
            className="w-full px-2 py-1 rounded border bg-background text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="City"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <input
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              placeholder="State"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              placeholder="Country"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
          </div>
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            rows={2}
            placeholder="Notes (parking, permits, access...)"
            className="w-full px-2 py-1 rounded border bg-background text-sm"
          />
          <div className="flex gap-2">
            <button
              onClick={() => create.mutate()}
              disabled={!form.name || create.isPending}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              Save
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-md border text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {list?.map((l: any) => (
          <div
            key={l.id}
            className="border rounded-lg bg-card p-3 flex items-start justify-between gap-3"
          >
            <div className="min-w-0 flex-1">
              <div className="font-medium">{l.name}</div>
              {(l.address || l.city) && (
                <div className="text-xs text-muted-foreground">
                  {[l.address, l.city, l.state, l.country]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              )}
              {l.notes && (
                <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {l.notes}
                </div>
              )}
            </div>
            <button
              onClick={() => {
                if (confirm(`Delete ${l.name}?`)) remove.mutate(l.id);
              }}
              className="text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 rounded p-1"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        {(!list || list.length === 0) && (
          <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
            No locations yet.
          </div>
        )}
      </div>
    </div>
  );
}
