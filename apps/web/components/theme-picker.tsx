"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { cn } from "../lib/utils";

/**
 * Global theme picker — Light or Dark. Sepia is reserved for the screenplay
 * editor's "paper mode" toggle (see ScreenplayEditor toolbar) and is NOT
 * available as a whole-app theme.
 */
const THEMES = [
  { key: "light", label: "Light", icon: Sun },
  { key: "dark", label: "Dark", icon: Moon },
] as const;

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Guard against the user having "sepia" lingering in localStorage from the
  // earlier version — coerce to dark on first mount.
  useEffect(() => {
    if (mounted && theme === "sepia") setTheme("dark");
  }, [mounted, theme, setTheme]);

  const current = mounted
    ? theme === "sepia"
      ? "dark"
      : (theme ?? "dark")
    : "dark";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 p-0.5 rounded-md border bg-card",
        compact && "gap-0",
      )}
    >
      {THEMES.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          onClick={() => setTheme(key)}
          title={label}
          className={cn(
            "flex items-center gap-1 rounded text-xs transition-colors",
            compact ? "p-1" : "px-2 py-1",
            current === key
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
          )}
        >
          <Icon className="w-3 h-3" />
          {!compact && <span>{label}</span>}
        </button>
      ))}
    </div>
  );
}
