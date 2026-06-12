"use client";

import { useQuery } from "@tanstack/react-query";
import { aiProviders, projects } from "../../../lib/api";
import { api } from "../../../lib/api";

export default function SettingsPage() {
  const { data: providersData } = useQuery({
    queryKey: ["providers", "all"],
    queryFn: () => aiProviders.list(),
  });
  const { data: projectsList } = useQuery({
    queryKey: ["projects"],
    queryFn: () => projects.list(),
  });

  return (
    <div className="p-8 max-w-5xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold mb-2">Settings</h1>
        <p className="text-sm text-muted-foreground">
          AI providers — set keys in <code className="font-mono">.env</code> to
          enable.
        </p>
      </div>

      {/* Per-project usage */}
      <div>
        <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground mb-2">
          Usage by project
        </h2>
        <div className="border rounded-lg bg-card divide-y">
          {projectsList?.map((p: any) => (
            <UsageRow key={p.id} project={p} />
          ))}
          {(!projectsList || projectsList.length === 0) && (
            <div className="px-4 py-6 text-sm text-muted-foreground text-center">
              No projects yet.
            </div>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground mb-2">
          Providers ({providersData?.length ?? 0})
        </h2>
        <div className="border rounded-lg bg-card divide-y">
          {providersData?.map((p: any) => (
            <div
              key={p.key}
              className="px-4 py-3 flex items-center justify-between"
            >
              <div>
                <div className="font-medium">{p.displayName}</div>
                <div className="text-xs text-muted-foreground">
                  {p.capabilities.join(" · ")} · {p.models.length} models
                </div>
              </div>
              <span
                className={
                  p.isConfigured
                    ? "text-xs px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                    : "text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground border"
                }
              >
                {p.isConfigured ? "Configured" : "No key set"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function UsageRow({ project }: { project: any }) {
  const { data: usage } = useQuery({
    queryKey: ["cost-usage", project.id],
    queryFn: () => api<any>(`/projects/${project.id}/cost/usage`),
  });
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between">
        <div className="font-medium">{project.title}</div>
        <div className="text-sm">
          <span className="text-muted-foreground mr-2">
            {usage?.jobCount ?? 0} runs
          </span>
          <strong>{usage?.totalInr ?? "₹0"}</strong>
        </div>
      </div>
      {usage?.byProvider?.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {usage.byProvider.map((p: any) => (
            <span
              key={p.key}
              className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
            >
              {p.displayName} {p.inr}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
