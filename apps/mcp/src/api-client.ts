/**
 * Thin HTTP client over the Cine Studio REST API.
 *
 * Reads auth token + API URL from env at construction time. The MCP transport
 * is stdio (single user per process), so a single global token is fine.
 *
 *   CINE_API_URL          default: http://localhost:4000
 *   CINE_API_TOKEN        required for authenticated calls
 *   CINE_USER_EMAIL +     OR — auto-login on startup if no token
 *   CINE_USER_PASSWORD
 */
export class CineApiClient {
  private baseUrl: string;
  private token: string | null;

  constructor(opts: { baseUrl?: string; token?: string | null } = {}) {
    this.baseUrl = (
      opts.baseUrl ??
      process.env.CINE_API_URL ??
      "http://localhost:4000"
    ).replace(/\/$/, "");
    this.token = opts.token ?? process.env.CINE_API_TOKEN ?? null;
  }

  setToken(t: string | null) {
    this.token = t;
  }

  /** Auto-login from env if no token yet. Returns true if a token is now available. */
  async ensureAuth(): Promise<boolean> {
    if (this.token) return true;
    const email = process.env.CINE_USER_EMAIL;
    const password = process.env.CINE_USER_PASSWORD;
    if (!email || !password) return false;
    try {
      const res = await this.post<{ accessToken: string }>(
        "/api/auth/login",
        { email, password },
        { auth: false },
      );
      this.token = res.accessToken;
      return true;
    } catch {
      return false;
    }
  }

  async get<T>(path: string, opts: { auth?: boolean } = {}): Promise<T> {
    return this.request<T>("GET", path, undefined, opts);
  }
  async post<T>(
    path: string,
    body?: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    return this.request<T>("POST", path, body, opts);
  }
  async patch<T>(
    path: string,
    body?: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    return this.request<T>("PATCH", path, body, opts);
  }
  async put<T>(
    path: string,
    body?: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    return this.request<T>("PUT", path, body, opts);
  }

  private async request<T>(
    method: string,
    path: string,
    body: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const auth = opts.auth ?? true;
    if (auth && this.token) headers["Authorization"] = `Bearer ${this.token}`;

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(
        `${method} ${path} → ${res.status}: ${text.slice(0, 400)}`,
      );
    }
    const ct = res.headers.get("content-type") ?? "";
    return (
      ct.includes("application/json")
        ? await res.json()
        : ((await res.text()) as any)
    ) as T;
  }
}
