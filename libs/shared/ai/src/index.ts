/**
 * Shared AI catalog metadata (kept out of the API to be importable by web/desktop too).
 * The API still owns the actual adapter logic; this is reference data + display helpers.
 */
export * from "./character-bible";

export const HIGGSFIELD_CAMERA_PRESETS = [
  { key: "bullet_time", label: "Bullet Time" },
  { key: "crash_zoom_in", label: "Crash Zoom In" },
  { key: "crash_zoom_out", label: "Crash Zoom Out" },
  { key: "vertigo", label: "Vertigo / Dolly Zoom" },
  { key: "arc_left", label: "Arc Left" },
  { key: "arc_right", label: "Arc Right" },
  { key: "dolly_in", label: "Dolly In" },
  { key: "dolly_out", label: "Dolly Out" },
  { key: "crane_up", label: "Crane Up" },
  { key: "crane_down", label: "Crane Down" },
  { key: "whip_pan", label: "Whip Pan" },
  { key: "fpv_drone", label: "FPV Drone" },
  { key: "orbit", label: "Orbit" },
  { key: "parallax", label: "Parallax" },
  { key: "snorricam", label: "SnorriCam" },
  { key: "dutch_in", label: "Dutch In" },
  { key: "static", label: "Static" },
] as const;

export const ASPECT_RATIOS = [
  { key: "16:9", label: "Widescreen (16:9)" },
  { key: "2.39:1", label: "Cinemascope (2.39:1)" },
  { key: "1.85:1", label: "Theatrical (1.85:1)" },
  { key: "4:3", label: "Academy (4:3)" },
  { key: "1:1", label: "Square (1:1)" },
  { key: "9:16", label: "Vertical (9:16)" },
] as const;

export const PROVIDER_GROUPS = {
  LLM: ["anthropic", "openai", "google"],
  IMAGE: [
    "fal",
    "replicate",
    "openai",
    "stability",
    "ideogram",
    "bfl",
    "leonardo",
    "google",
  ],
  VIDEO: [
    "fal",
    "replicate",
    "runway",
    "luma",
    "higgsfield",
    "kling",
    "pika",
    "minimax",
    "heygen",
    "synthesia",
    "google",
  ],
} as const;
