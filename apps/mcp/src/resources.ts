/**
 * MCP resources — read-only project artifacts exposed as `cinestudio://...` URIs.
 *
 * Resources let an MCP client (Claude Code) load specific project context into
 * its conversation without explicit tool calls. Useful for "summarize my project"
 * or "find the scene about the diner".
 */
import { CineApiClient } from "./api-client";

export interface McpResource {
  uri: string;
  name: string;
  mimeType: string;
  description?: string;
}

/** List the dynamic resources available — one per project. */
export async function listResources(
  api: CineApiClient,
): Promise<McpResource[]> {
  await api.ensureAuth();
  let projects: any[] = [];
  try {
    projects = await api.get<any[]>("/api/projects");
  } catch {
    return [];
  }

  const out: McpResource[] = [];
  for (const p of projects) {
    out.push(
      {
        uri: `cinestudio://projects/${p.slug}`,
        name: `Project: ${p.title}`,
        mimeType: "application/json",
        description: "Project metadata + counts",
      },
      {
        uri: `cinestudio://projects/${p.slug}/screenplay`,
        name: `${p.title} — screenplay`,
        mimeType: "text/plain",
        description: "Combined screenplay text",
      },
      {
        uri: `cinestudio://projects/${p.slug}/breakdown`,
        name: `${p.title} — breakdown`,
        mimeType: "application/json",
        description: "Characters + elements + per-scene tags",
      },
      {
        uri: `cinestudio://projects/${p.slug}/state`,
        name: `${p.title} — workflow state`,
        mimeType: "application/json",
        description: "Current phase + gate ladder",
      },
    );
  }
  return out;
}

/** Fetch a single resource's contents. */
export async function readResource(
  uri: string,
  api: CineApiClient,
): Promise<{
  contents: Array<{ uri: string; mimeType: string; text: string }>;
}> {
  await api.ensureAuth();
  const m = uri.match(/^cinestudio:\/\/projects\/([^/]+)(?:\/(.+))?$/);
  if (!m) throw new Error(`Unknown resource URI: ${uri}`);
  const [, slug, suffix] = m;

  const project = await api.get<any>(`/api/projects/${slug}`);

  if (!suffix) {
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(project, null, 2),
        },
      ],
    };
  }
  if (suffix === "screenplay") {
    const screenplays = await api.get<any[]>(
      `/api/projects/${project.id}/screenplays`,
    );
    const scenes = await api.get<any[]>(`/api/projects/${project.id}/scenes`);
    const text = scenes
      .map((s) => `=== Scene ${s.sceneNumber} — ${s.heading} ===\n${s.content}`)
      .join("\n\n");
    return {
      contents: [
        {
          uri,
          mimeType: "text/plain",
          text: text || `(no scenes; ${screenplays.length} screenplays)`,
        },
      ],
    };
  }
  if (suffix === "breakdown") {
    const breakdown = await api.get<any>(
      `/api/projects/${project.id}/breakdown`,
    );
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(breakdown, null, 2),
        },
      ],
    };
  }
  if (suffix === "state") {
    const state = await api.get<any>(`/api/projects/${project.id}/state`);
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(state, null, 2),
        },
      ],
    };
  }
  throw new Error(`Unknown resource suffix: ${suffix}`);
}
