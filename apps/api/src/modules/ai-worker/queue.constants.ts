export const AI_QUEUE = "ai-generation";

export const JOB_KINDS = {
  SUBMIT_STORYBOARD: "submit-storyboard",
  POLL_STORYBOARD: "poll-storyboard",
  SUBMIT_VIDEO: "submit-video",
  POLL_VIDEO: "poll-video",
  STITCH_SCENE_PREVIS: "stitch-scene-previs",
} as const;

/**
 * Exponential-ish backoff for polling — fast at the start, capped at 30s.
 * Index 0 → 3s, 1 → 5s, 2 → 8s, 3 → 13s, 4 → 21s, 5+ → 30s.
 */
export function pollDelayMs(attempt: number): number {
  const ladder = [3000, 5000, 8000, 13000, 21000];
  return ladder[Math.min(attempt, ladder.length - 1)] ?? 30000;
}

/** Hard ceiling on polling so we don't loop forever on a stuck provider. */
export const MAX_POLL_ATTEMPTS = 60; // ~25 min at 30s cap
