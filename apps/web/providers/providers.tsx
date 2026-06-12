"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { useState, useEffect } from "react";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { refetchOnWindowFocus: false, staleTime: 30_000 },
        },
      }),
  );
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      themes={["light", "dark"]}
      enableSystem={false}
      enableColorScheme={false}
    >
      <QueryClientProvider client={qc}>
        {children}
        <SonnerWithTheme />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

/** sonner picks colors from the prop; bind it to the active theme so toasts match. */
function SonnerWithTheme() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const t = !mounted
    ? "dark"
    : resolvedTheme === "sepia"
      ? "light"
      : (resolvedTheme as "light" | "dark");
  return <Toaster richColors theme={t} position="bottom-right" />;
}
