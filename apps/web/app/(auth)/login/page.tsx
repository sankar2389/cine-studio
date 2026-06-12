"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { auth } from "../../../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@cinestudio.dev");
  const [password, setPassword] = useState("Test@1234");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const r = await auth.login(email, password);
            localStorage.setItem("cs.accessToken", r.accessToken);
            localStorage.setItem("cs.refreshToken", r.refreshToken);
            localStorage.setItem("cs.user", JSON.stringify(r.user));
            router.push("/");
          } catch (e: any) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        }}
        className="w-full max-w-sm border rounded-lg p-6 bg-card space-y-4"
      >
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider">
            Cine Studio
          </div>
          <h1 className="text-2xl font-semibold mt-1">Sign in</h1>
        </div>
        <label className="block">
          <span className="block text-sm mb-1 text-muted-foreground">
            Email
          </span>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            type="email"
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </label>
        <label className="block">
          <span className="block text-sm mb-1 text-muted-foreground">
            Password
          </span>
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            type="password"
            className="w-full px-3 py-2 rounded-md border bg-background"
          />
        </label>
        {err && (
          <div className="text-sm text-rose-700 dark:text-rose-400">{err}</div>
        )}
        <button
          disabled={busy}
          className="w-full py-2 rounded-md bg-primary text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div className="text-xs text-muted-foreground text-center">
          No account?{" "}
          <Link href="/register" className="text-primary underline">
            Register
          </Link>
        </div>
      </form>
    </div>
  );
}
