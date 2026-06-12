const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

function token(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("cs.accessToken");
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const t = token();
  if (t) headers.set("Authorization", `Bearer ${t}`);
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (res.status === 401 && typeof window !== "undefined") {
    window.localStorage.removeItem("cs.accessToken");
    window.localStorage.removeItem("cs.refreshToken");
    window.localStorage.removeItem("cs.user");
    if (!window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${body.slice(0, 400)}`);
  }
  const ct = res.headers.get("content-type") || "";
  return ct.includes("application/json")
    ? res.json()
    : (res.text() as unknown as T);
}

export const auth = {
  login: (email: string, password: string) =>
    api<{ accessToken: string; refreshToken: string; user: any }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      },
    ),
  register: (email: string, password: string, name: string) =>
    api<{ accessToken: string; refreshToken: string; user: any }>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ email, password, name }),
      },
    ),
};

export const projects = {
  list: () => api<any[]>("/projects"),
  get: (id: string) => api<any>(`/projects/${id}`),
  create: (data: any) =>
    api<any>("/projects", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    api<any>(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

export const demos = {
  loadInterstellar: () =>
    api<{ reused: boolean; project: any }>("/demos/interstellar/load", {
      method: "POST",
    }),
};

export const locations = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/locations`),
  create: (projectId: string, data: any) =>
    api<any>(`/projects/${projectId}/locations`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (projectId: string, id: string, data: any) =>
    api<any>(`/projects/${projectId}/locations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  remove: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/locations/${id}`, { method: "DELETE" }),
};

export const contacts = {
  list: (projectId?: string) =>
    api<any[]>(`/contacts${projectId ? `?projectId=${projectId}` : ""}`),
  create: (data: any) =>
    api<any>("/contacts", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    api<any>(`/contacts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  remove: (id: string) => api<any>(`/contacts/${id}`, { method: "DELETE" }),
};

export const tasks = {
  list: (projectId?: string) =>
    api<any[]>(`/tasks${projectId ? `?projectId=${projectId}` : ""}`),
  create: (data: any) =>
    api<any>("/tasks", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    api<any>(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  remove: (id: string) => api<any>(`/tasks/${id}`, { method: "DELETE" }),
};

export const media = {
  list: (projectId?: string, kind?: string) => {
    const qs = new URLSearchParams();
    if (projectId) qs.set("projectId", projectId);
    if (kind) qs.set("kind", kind);
    const s = qs.toString();
    return api<any[]>(`/media${s ? `?${s}` : ""}`);
  },
};

export const screenplays = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/screenplays`),
  get: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/screenplays/${id}`),
  create: (projectId: string, data: any) =>
    api<any>(`/projects/${projectId}/screenplays`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  import: (projectId: string, file: File, title?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (title) fd.append("title", title);
    return api<any>(`/projects/${projectId}/screenplays/import`, {
      method: "POST",
      body: fd,
    });
  },
  remove: (projectId: string, id: string) =>
    api<{ success: boolean }>(`/projects/${projectId}/screenplays/${id}`, {
      method: "DELETE",
    }),
};

export const scenes = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/scenes`),
  get: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/scenes/${id}`),
};

export const breakdown = {
  get: (projectId: string) => api<any>(`/projects/${projectId}/breakdown`),
  extract: (projectId: string, providerKey = "anthropic", modelKey?: string) =>
    api<any>(`/projects/${projectId}/breakdown/extract`, {
      method: "POST",
      body: JSON.stringify({ providerKey, modelKey }),
    }),
};

export const shots = {
  list: (projectId: string, sceneId?: string) =>
    api<any[]>(
      `/projects/${projectId}/shots${sceneId ? `?sceneId=${sceneId}` : ""}`,
    ),
  generate: (projectId: string, sceneId: string, opts: any = {}) =>
    api<any>(`/projects/${projectId}/shots/scene/${sceneId}/generate`, {
      method: "POST",
      body: JSON.stringify(opts),
    }),
  importCsv: (projectId: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return api<{ imported: number; skipped: number; totalRows: number }>(
      `/projects/${projectId}/shots/import`,
      { method: "POST", body: fd },
    );
  },
};

export const storyboards = {
  list: (projectId: string, shotId: string) =>
    api<any[]>(`/projects/${projectId}/storyboards?shotId=${shotId}`),
  preview: (projectId: string, shotId: string) =>
    api<{ layers: any; finalPrompt: string; referenceUrls: string[] }>(
      `/projects/${projectId}/storyboards/preview?shotId=${shotId}`,
    ),
  generate: (projectId: string, body: any) =>
    api<any>(`/projects/${projectId}/storyboards/generate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  select: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/storyboards/${id}/select`, {
      method: "POST",
    }),
};

export const videos = {
  list: (projectId: string, shotId?: string) =>
    api<any[]>(
      `/projects/${projectId}/videos${shotId ? `?shotId=${shotId}` : ""}`,
    ),
  generate: (projectId: string, body: any) =>
    api<any>(`/projects/${projectId}/videos/generate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  stitchScene: (projectId: string, sceneId: string) =>
    api<any>(`/projects/${projectId}/videos/scene/${sceneId}/stitch`, {
      method: "POST",
    }),
};

export const aiJobs = {
  status: (id: string) => api<any>(`/ai/jobs/${id}`),
  list: (projectId: string, kind?: string) =>
    api<any[]>(`/ai/jobs?projectId=${projectId}${kind ? `&kind=${kind}` : ""}`),
};

export const callsheets = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/callsheets`),
  exportPdf: (projectId: string, id: string) =>
    api<{ url: string }>(`/projects/${projectId}/callsheets/${id}/pdf`, {
      method: "POST",
    }),
};

export const aiProviders = {
  list: (capability?: string) =>
    api<any[]>(`/ai/providers${capability ? `?capability=${capability}` : ""}`),
};

export const projectState = {
  get: (projectId: string) => api<any>(`/projects/${projectId}/state`),
};

export const characters = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/characters`),
  get: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/characters/${id}`),
  update: (projectId: string, id: string, data: any) =>
    api<any>(`/projects/${projectId}/characters/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  putBible: (projectId: string, id: string, bible: any) =>
    api<any>(`/projects/${projectId}/characters/${id}/bible`, {
      method: "PUT",
      body: JSON.stringify({ bible }),
    }),
  previewBible: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/characters/${id}/bible/preview`),
};

export const cost = {
  estimate: (body: {
    providerKey: string;
    modelKey?: string;
    numImages?: number;
    durationSec?: number;
    textChars?: number;
    numVariants?: number;
  }) =>
    api<any>("/ai/cost/estimate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  usage: (projectId: string) => api<any>(`/projects/${projectId}/cost/usage`),
  catalog: () => api<any>("/ai/cost/catalog"),
};

export const audio = {
  list: (projectId: string, kind?: string) =>
    api<any[]>(`/projects/${projectId}/audio${kind ? `?kind=${kind}` : ""}`),
  generate: (projectId: string, body: any) =>
    api<any>(`/projects/${projectId}/audio/generate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  select: (projectId: string, id: string) =>
    api<any>(`/projects/${projectId}/audio/${id}/select`, { method: "POST" }),
  voices: (projectId: string) =>
    api<any[]>(`/projects/${projectId}/audio/voices/elevenlabs`),
};

export const nleExport = {
  list: (projectId: string) => api<any[]>(`/projects/${projectId}/exports`),
  create: (projectId: string, format: "FCPXML" | "CAPCUT_JSON" | "EDL") =>
    api<any>(`/projects/${projectId}/exports`, {
      method: "POST",
      body: JSON.stringify({ format }),
    }),
};
