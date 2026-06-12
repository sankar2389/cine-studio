// Placeholder — auth helpers shared between web/desktop (token storage, decoding).
// Server-side JWT logic lives in apps/api.
export const TOKEN_KEYS = {
  access: "cs.accessToken",
  refresh: "cs.refreshToken",
  user: "cs.user",
} as const;
