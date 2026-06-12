/**
 * Many user agents (bookmark importers, RSS readers, some browsers as a
 * defensive fallback) still probe /favicon.ico even when a <link rel="icon">
 * is declared. Serve them the same SVG so they get a 200 instead of 404.
 */
import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";

// Next.js dev/prod cwd resolves to apps/web (the Next project root).
const svg = readFileSync(join(process.cwd(), "public/icon.svg"));

export function GET() {
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
