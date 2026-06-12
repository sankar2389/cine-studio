"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { auth } from "../../../lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
            const r = await auth.register(email, password, name);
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
        <h1 className="text-2xl font-semibold">Create your account</h1>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          required
          className="w-full px-3 py-2 rounded-md border bg-background"
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          required
          type="email"
          className="w-full px-3 py-2 rounded-md border bg-background"
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 8)"
          required
          type="password"
          minLength={8}
          className="w-full px-3 py-2 rounded-md border bg-background"
        />
        {err && (
          <div className="text-sm text-rose-700 dark:text-rose-400">{err}</div>
        )}
        <button
          disabled={busy}
          className="w-full py-2 rounded-md bg-primary text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Creating…" : "Create account"}
        </button>
        <div className="text-xs text-muted-foreground text-center">
          Already have an account?{" "}
          <Link href="/login" className="text-primary underline">
            Sign in
          </Link>
        </div>
      </form>
    </div>
  );
}
