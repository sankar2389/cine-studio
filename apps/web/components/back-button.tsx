"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

const TOP_LEVEL = [
  "/",
  "/projects",
  "/tasks",
  "/settings",
  "/login",
  "/register",
];

/**
 * Inline back button sized to fit inside the (app) layout's header strip.
 * Renders nothing on the top-level routes where there's no meaningful "back".
 * Uses browser history first, falls back to /projects if there is none.
 */
export function BackButton() {
  const router = useRouter();
  const pathname = usePathname() ?? "";

  if (TOP_LEVEL.includes(pathname)) return null;

  return (
    <button
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          router.back();
        } else {
          router.push("/projects");
        }
      }}
      title="Back"
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs hover:bg-accent transition-colors"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      Back
    </button>
  );
}

/** Renders nothing if BackButton would be null — used to skip the header strip cleanly. */
export function isBackButtonVisible(pathname: string): boolean {
  return !TOP_LEVEL.includes(pathname);
}
