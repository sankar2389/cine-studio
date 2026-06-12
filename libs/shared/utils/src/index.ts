export function formatDuration(sec?: number | null): string {
  if (!sec && sec !== 0) return "–";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export function safeJsonParse<T = unknown>(s: string): T | null {
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

export function pageToSeconds(pages: number): number {
  return Math.round(pages * 60);
}

export function aspectRatioToDims(
  aspectRatio: string,
  longEdge = 1024,
): { width: number; height: number } {
  const [a, b] = aspectRatio.split(":").map(Number);
  if (!a || !b) return { width: longEdge, height: longEdge };
  return a >= b
    ? { width: longEdge, height: Math.round((longEdge * b) / a) }
    : { width: Math.round((longEdge * a) / b), height: longEdge };
}
