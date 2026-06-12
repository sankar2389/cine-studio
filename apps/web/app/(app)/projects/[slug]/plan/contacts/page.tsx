"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, contacts } from "../../../../../../lib/api";
import { Users, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const TYPES = ["CAST", "CREW", "VENDOR", "CLIENT", "AGENCY", "OTHER"];

export default function ContactsPage() {
  const { slug } = useParams<{ slug: string }>();
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
  });
  const { data: list } = useQuery({
    queryKey: ["contacts", project?.id],
    queryFn: () => contacts.list(project.id),
    enabled: !!project?.id,
  });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "CAST",
    role: "",
    department: "",
    email: "",
    phone: "",
  });

  const create = useMutation({
    mutationFn: () => contacts.create({ ...form, projectId: project.id }),
    onSuccess: () => {
      toast.success("Contact added");
      qc.invalidateQueries({ queryKey: ["contacts", project.id] });
      setShowForm(false);
      setForm({
        name: "",
        type: "CAST",
        role: "",
        department: "",
        email: "",
        phone: "",
      });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => contacts.remove(id),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["contacts", project.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const byType = (list ?? []).reduce((acc: any, c: any) => {
    (acc[c.type] ??= []).push(c);
    return acc;
  }, {});

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
            <Users className="w-5 h-5" /> Contacts ({list?.length ?? 0})
          </h1>
          <p className="text-sm text-muted-foreground">
            Cast, crew, vendors. Used to populate call sheets.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm"
        >
          <Plus className="w-4 h-4" /> Add contact
        </button>
      </div>

      {showForm && (
        <div className="border rounded-lg p-4 bg-card mb-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Name"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="px-2 py-1 rounded border bg-background text-sm"
            >
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <input
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              placeholder="Role (e.g. Director)"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <input
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              placeholder="Department (e.g. Camera)"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone"
              className="px-2 py-1 rounded border bg-background text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => create.mutate()}
              disabled={!form.name || create.isPending}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              {create.isPending ? "Saving…" : "Save"}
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

      {TYPES.filter((t) => byType[t]?.length).map((t) => (
        <div key={t} className="mb-4">
          <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">
            {t} ({byType[t].length})
          </div>
          <div className="space-y-1">
            {byType[t].map((c: any) => (
              <div
                key={c.id}
                className="border rounded-md bg-card px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {[c.role, c.department, c.email, c.phone]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <button
                  onClick={() => {
                    if (confirm(`Delete ${c.name}?`)) remove.mutate(c.id);
                  }}
                  className="text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 rounded p-1"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}

      {(!list || list.length === 0) && (
        <div className="border-dashed border rounded-lg p-8 text-center text-sm text-muted-foreground">
          No contacts yet.
        </div>
      )}
    </div>
  );
}
