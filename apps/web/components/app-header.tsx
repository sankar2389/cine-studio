"use client";

import { usePathname } from "next/navigation";
import { BackButton, isBackButtonVisible } from "./back-button";

/**
 * Slim sticky header at the top of <main>. Holds the Back button (and could
 * hold breadcrumbs / quick actions later). Hidden on the top-level routes
 * where Back would be invisible — keeps full-bleed pages clean.
 */
export function AppHeader() {
  const pathname = usePathname() ?? "";
  if (!isBackButtonVisible(pathname)) return null;

  return (
    <header className="border-b px-3 py-1.5 flex items-center gap-2 shrink-0 sticky top-0 bg-background/85 backdrop-blur z-30">
      <BackButton />
    </header>
  );
}
