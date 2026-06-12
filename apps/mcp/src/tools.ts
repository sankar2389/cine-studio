/**
 * Tool definitions for the Cine Studio MCP server.
 *
 * Each tool exposes a typed JSON schema to the MCP client (Claude Code / Cursor)
 * + a handler that calls the REST API. Handlers stringify their output as MCP
 * text content — Claude reads the JSON and decides what to do next.
 */
import { z } from "zod";
import { CineApiClient } from "./api-client";

export interface McpToolDef {
  name: string;
  title: string;
  description: string;
  /** Plain JSON Schema (MCP wants this shape, not a zod schema). */
  inputSchema: Record<string, unknown>;
  handler: (args: any, api: CineApiClient) => Promise<unknown>;
}

const projectIdField = {
  type: "string",
  description: "Project ID (cuid) or slug.",
};
const optStr = { type: "string" };

export function buildTools(): McpToolDef[] {
  return [
    // ============== Projects ==============
    {
      name: "cs_list_projects",
      title: "List projects",
      description:
        "List all projects the authenticated user owns or is a member of.",
      inputSchema: { type: "object", properties: {} },
      handler: async (_args, api) => api.get("/api/projects"),
    },
    {
      name: "cs_get_project",
      title: "Get project",
      description:
        "Get a project by id or slug. Returns project metadata + counts of scenes/shots/storyboards/clips.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}`),
    },
    {
      name: "cs_create_project",
      title: "Create project",
      description:
        "Create a new project. Returns the created project including its auto-generated slug.",
      inputSchema: {
        type: "object",
        required: ["title"],
        properties: {
          title: { type: "string" },
          type: {
            type: "string",
            enum: [
              "FEATURE_FILM",
              "SHORT_FILM",
              "SERIES",
              "EPISODE",
              "MUSIC_VIDEO",
              "COMMERCIAL",
              "DOCUMENTARY",
              "WEB_SERIES",
              "REEL",
              "OTHER",
            ],
            description: "Project type. Defaults to SHORT_FILM.",
          },
          logline: optStr,
          synopsis: optStr,
        },
      },
      handler: async (body, api) => api.post("/api/projects", body),
    },
    {
      name: "cs_get_project_state",
      title: "Get project state (workflow gates)",
      description:
        "Returns the current workflow phase, next-action hint, and gate ladder for the project. Use this to decide what to do next.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/state`),
    },

    // ============== Screenplays + scenes ==============
    {
      name: "cs_list_screenplays",
      title: "List screenplays for a project",
      description: "List screenplays attached to a project.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/screenplays`),
    },
    {
      name: "cs_create_screenplay",
      title: "Create screenplay (from text)",
      description:
        "Create a screenplay from raw Fountain or plain text. Scenes are auto-parsed from INT./EXT. sluglines.",
      inputSchema: {
        type: "object",
        required: ["projectId", "title", "rawText"],
        properties: {
          projectId: projectIdField,
          title: { type: "string" },
          rawText: { type: "string" },
          format: { type: "string", enum: ["FOUNTAIN", "PLAIN_TEXT", "TXT"] },
        },
      },
      handler: async ({ projectId, ...body }, api) =>
        api.post(`/api/projects/${projectId}/screenplays`, body),
    },
    {
      name: "cs_list_scenes",
      title: "List scenes",
      description: "List scenes for a project (ordered by index).",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/scenes`),
    },
    {
      name: "cs_get_scene",
      title: "Get scene",
      description:
        "Get a scene with its shots, storyboards, video clips, and breakdown elements.",
      inputSchema: {
        type: "object",
        required: ["projectId", "sceneId"],
        properties: { projectId: projectIdField, sceneId: { type: "string" } },
      },
      handler: async ({ projectId, sceneId }, api) =>
        api.get(`/api/projects/${projectId}/scenes/${sceneId}`),
    },

    // ============== Breakdown ==============
    {
      name: "cs_get_breakdown",
      title: "Get breakdown",
      description:
        "Get the breakdown for a project (characters + elements + per-scene tags).",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/breakdown`),
    },
    {
      name: "cs_run_breakdown",
      title: "Run AI breakdown extraction",
      description:
        "Run Claude across all scenes to extract characters, props, wardrobe, locations, SFX/VFX. Synchronous (~30s for a 10-scene script).",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: projectIdField,
          providerKey: {
            type: "string",
            description: "Defaults to anthropic.",
          },
          modelKey: {
            type: "string",
            description: "Defaults to claude-sonnet-4-6.",
          },
        },
      },
      handler: async ({ projectId, ...body }, api) =>
        api.post(`/api/projects/${projectId}/breakdown/extract`, body),
    },

    // ============== Characters / Bible ==============
    {
      name: "cs_list_characters",
      title: "List characters",
      description: "List characters for a project.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/characters`),
    },
    {
      name: "cs_update_character_bible",
      title: "Update character bible",
      description:
        "Replace the structured visual/voice identity (CharacterBible JSON) for a character. Pass the full bible object to set, or null to clear.",
      inputSchema: {
        type: "object",
        required: ["projectId", "characterId", "bible"],
        properties: {
          projectId: projectIdField,
          characterId: { type: "string" },
          bible: {
            type: "object",
            description:
              "CharacterBible — face/wardrobe/props/lighting/style/voice slots",
            properties: {
              face: {
                type: "object",
                properties: {
                  description: { type: "string" },
                  refUrls: { type: "array", items: { type: "string" } },
                  prompt: { type: "string" },
                },
              },
              wardrobe: {
                type: "object",
                properties: {
                  description: { type: "string" },
                  refUrls: { type: "array", items: { type: "string" } },
                  items: { type: "array", items: { type: "string" } },
                },
              },
              props: {
                type: "object",
                properties: {
                  description: { type: "string" },
                  items: { type: "array", items: { type: "string" } },
                },
              },
              lighting: {
                type: "object",
                properties: {
                  description: { type: "string" },
                  keyTone: {
                    type: "string",
                    enum: ["warm", "cold", "neutral"],
                  },
                },
              },
              style: {
                type: "object",
                properties: {
                  description: { type: "string" },
                  refUrls: { type: "array", items: { type: "string" } },
                },
              },
              voice: {
                type: "object",
                properties: {
                  providerKey: { type: "string" },
                  modelKey: { type: "string" },
                  voiceId: { type: "string" },
                },
              },
            },
          },
        },
      },
      handler: async ({ projectId, characterId, bible }, api) =>
        api.put(`/api/projects/${projectId}/characters/${characterId}/bible`, {
          bible,
        }),
    },

    // ============== Shots ==============
    {
      name: "cs_list_shots",
      title: "List shots",
      description: "List shots for a project or a specific scene.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField, sceneId: { type: "string" } },
      },
      handler: async ({ projectId, sceneId }, api) =>
        api.get(
          `/api/projects/${projectId}/shots${sceneId ? `?sceneId=${sceneId}` : ""}`,
        ),
    },
    {
      name: "cs_generate_shots",
      title: "Generate AI shot list for a scene",
      description:
        "Ask Claude to draft a shot list for the given scene. Replaces any existing shots for that scene.",
      inputSchema: {
        type: "object",
        required: ["projectId", "sceneId"],
        properties: {
          projectId: projectIdField,
          sceneId: { type: "string" },
          targetShots: { type: "integer" },
          providerKey: { type: "string" },
          modelKey: { type: "string" },
        },
      },
      handler: async ({ projectId, sceneId, ...body }, api) =>
        api.post(
          `/api/projects/${projectId}/shots/scene/${sceneId}/generate`,
          body,
        ),
    },

    // ============== Storyboards ==============
    {
      name: "cs_list_storyboards",
      title: "List storyboards for a shot",
      description:
        "List all storyboard variants for a shot (ordered by variantIndex).",
      inputSchema: {
        type: "object",
        required: ["projectId", "shotId"],
        properties: { projectId: projectIdField, shotId: { type: "string" } },
      },
      handler: async ({ projectId, shotId }, api) =>
        api.get(`/api/projects/${projectId}/storyboards?shotId=${shotId}`),
    },
    {
      name: "cs_preview_storyboard_prompt",
      title: "Preview the compiled storyboard prompt",
      description:
        "Returns the layered prompt (subject/action/environment/cinematography/style) that would be sent for this shot — without spending a generation.",
      inputSchema: {
        type: "object",
        required: ["projectId", "shotId"],
        properties: { projectId: projectIdField, shotId: { type: "string" } },
      },
      handler: async ({ projectId, shotId }, api) =>
        api.get(
          `/api/projects/${projectId}/storyboards/preview?shotId=${shotId}`,
        ),
    },
    {
      name: "cs_generate_storyboard",
      title: "Generate storyboard",
      description:
        "Queue image generation for a shot. Creates new variants (never overwrites). Returns immediately; poll cs_list_storyboards for status.",
      inputSchema: {
        type: "object",
        required: ["projectId", "shotId"],
        properties: {
          projectId: projectIdField,
          shotId: { type: "string" },
          providerKey: { type: "string", description: "Defaults to fal." },
          modelKey: {
            type: "string",
            description: "Defaults to fal-ai/flux-pro/v1.1.",
          },
          numVariants: { type: "integer", minimum: 1, maximum: 6 },
          aspectRatio: {
            type: "string",
            enum: ["16:9", "2.39:1", "1:1", "9:16", "4:3"],
          },
          characterRefUrl: { type: "string" },
          styleRefUrl: { type: "string" },
          promptOverride: { type: "string" },
        },
      },
      handler: async ({ projectId, ...body }, api) =>
        api.post(`/api/projects/${projectId}/storyboards/generate`, body),
    },
    {
      name: "cs_select_storyboard",
      title: "Mark a storyboard variant as selected",
      description:
        'Promote a variant to "selected" — downstream video generation will use it.',
      inputSchema: {
        type: "object",
        required: ["projectId", "storyboardId"],
        properties: {
          projectId: projectIdField,
          storyboardId: { type: "string" },
        },
      },
      handler: async ({ projectId, storyboardId }, api) =>
        api.post(
          `/api/projects/${projectId}/storyboards/${storyboardId}/select`,
        ),
    },

    // ============== Videos ==============
    {
      name: "cs_list_videos",
      title: "List video clips",
      description:
        "List video clips for a project (or for one shot if shotId is given).",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField, shotId: { type: "string" } },
      },
      handler: async ({ projectId, shotId }, api) =>
        api.get(
          `/api/projects/${projectId}/videos${shotId ? `?shotId=${shotId}` : ""}`,
        ),
    },
    {
      name: "cs_generate_video",
      title: "Generate image-to-video clip",
      description:
        "Queue an image-to-video clip from the selected storyboard. Async — poll cs_list_videos for status.",
      inputSchema: {
        type: "object",
        required: ["projectId", "shotId"],
        properties: {
          projectId: projectIdField,
          shotId: { type: "string" },
          providerKey: {
            type: "string",
            description:
              "fal | runway | luma | higgsfield | kling | pika | replicate.",
          },
          modelKey: { type: "string" },
          durationSec: { type: "integer", minimum: 2, maximum: 30 },
          aspectRatio: { type: "string" },
          cameraMovement: {
            type: "string",
            description:
              "Higgsfield preset (bullet_time, vertigo, dolly_in, etc.) — only for higgsfield provider.",
          },
          motionPrompt: { type: "string" },
        },
      },
      handler: async ({ projectId, ...body }, api) =>
        api.post(`/api/projects/${projectId}/videos/generate`, body),
    },
    {
      name: "cs_stitch_scene_previs",
      title: "Stitch scene previs",
      description:
        "Concatenate all SUCCEEDED clips for a scene into a single previs MP4 via ffmpeg. Async.",
      inputSchema: {
        type: "object",
        required: ["projectId", "sceneId"],
        properties: { projectId: projectIdField, sceneId: { type: "string" } },
      },
      handler: async ({ projectId, sceneId }, api) =>
        api.post(`/api/projects/${projectId}/videos/scene/${sceneId}/stitch`),
    },

    // ============== Audio ==============
    {
      name: "cs_list_audio",
      title: "List audio clips",
      description:
        "List audio clips for a project (optionally filter by kind: VOICEOVER, DIALOGUE, MUSIC, SFX, AMBIENT).",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: projectIdField,
          kind: {
            type: "string",
            enum: ["VOICEOVER", "DIALOGUE", "MUSIC", "SFX", "AMBIENT"],
          },
        },
      },
      handler: async ({ projectId, kind }, api) =>
        api.get(
          `/api/projects/${projectId}/audio${kind ? `?kind=${kind}` : ""}`,
        ),
    },
    {
      name: "cs_generate_audio",
      title: "Generate audio",
      description:
        "Generate TTS (voiceover/dialogue) via ElevenLabs, or music/SFX via Suno/Mubert (when configured).",
      inputSchema: {
        type: "object",
        required: ["projectId", "kind", "providerKey"],
        properties: {
          projectId: projectIdField,
          kind: {
            type: "string",
            enum: ["VOICEOVER", "DIALOGUE", "MUSIC", "SFX", "AMBIENT"],
          },
          providerKey: {
            type: "string",
            description: "elevenlabs | suno | mubert",
          },
          modelKey: { type: "string" },
          text: { type: "string", description: "For TTS kinds." },
          prompt: { type: "string", description: "For music/SFX kinds." },
          voiceId: {
            type: "string",
            description:
              "ElevenLabs voice id. Defaults to character.voiceId if characterId given.",
          },
          characterId: { type: "string" },
          sceneId: { type: "string" },
          shotId: { type: "string" },
          durationSec: { type: "integer" },
        },
      },
      handler: async ({ projectId, ...body }, api) =>
        api.post(`/api/projects/${projectId}/audio/generate`, body),
    },

    // ============== Cost ==============
    {
      name: "cs_estimate_cost",
      title: "Estimate generation cost",
      description:
        "Preflight cost estimate (USD + INR) for a generation, before you spend.",
      inputSchema: {
        type: "object",
        required: ["providerKey"],
        properties: {
          providerKey: { type: "string" },
          modelKey: { type: "string" },
          numImages: { type: "integer" },
          durationSec: { type: "integer" },
          textChars: { type: "integer" },
          numVariants: { type: "integer" },
        },
      },
      handler: async (body, api) => api.post("/api/ai/cost/estimate", body),
    },
    {
      name: "cs_get_usage",
      title: "Get project usage (cost)",
      description:
        "Returns total spend + per-provider breakdown for a project.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/cost/usage`),
    },

    // ============== Providers ==============
    {
      name: "cs_list_providers",
      title: "List AI providers + models",
      description:
        "Returns the full provider catalog with each provider's models. Filter by capability (TEXT, IMAGE, IMAGE_TO_VIDEO, TTS, MUSIC, etc.) Configured providers have isConfigured=true.",
      inputSchema: {
        type: "object",
        properties: {
          capability: {
            type: "string",
            enum: [
              "TEXT",
              "IMAGE",
              "IMAGE_EDIT",
              "IMAGE_TO_IMAGE",
              "IMAGE_TO_VIDEO",
              "TEXT_TO_VIDEO",
              "VIDEO_TO_VIDEO",
              "AUDIO",
              "TTS",
              "STT",
              "EMBEDDING",
              "MUSIC",
              "SFX",
              "VOICE_CLONE",
            ],
          },
        },
      },
      handler: async ({ capability }, api) =>
        api.get(
          `/api/ai/providers${capability ? `?capability=${capability}` : ""}`,
        ),
    },

    // ============== Export ==============
    {
      name: "cs_list_exports",
      title: "List NLE exports",
      description:
        "List past NLE exports (FCPXML / CapCut JSON / EDL) for a project.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: { projectId: projectIdField },
      },
      handler: async ({ projectId }, api) =>
        api.get(`/api/projects/${projectId}/exports`),
    },
    {
      name: "cs_create_export",
      title: "Export to NLE",
      description:
        "Generate an editable timeline for the project. Returns the download URL.",
      inputSchema: {
        type: "object",
        required: ["projectId", "format"],
        properties: {
          projectId: projectIdField,
          format: { type: "string", enum: ["FCPXML", "CAPCUT_JSON", "EDL"] },
        },
      },
      handler: async ({ projectId, format }, api) =>
        api.post(`/api/projects/${projectId}/exports`, { format }),
    },

    // ============== Job status ==============
    {
      name: "cs_get_job",
      title: "Get AI job status",
      description:
        "Get a single AI generation job's current status. Use after _generate_* to poll until SUCCEEDED/FAILED.",
      inputSchema: {
        type: "object",
        required: ["jobId"],
        properties: { jobId: { type: "string" } },
      },
      handler: async ({ jobId }, api) => api.get(`/api/ai/jobs/${jobId}`),
    },
  ];
}
