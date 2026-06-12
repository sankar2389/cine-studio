import { AICapability } from "@prisma/client";

export interface ProviderModel {
  modelKey: string;
  displayName: string;
  capability: AICapability;
  supportsRefImage?: boolean;
  supportsMotion?: boolean;
  maxDurationSec?: number;
  maxWidth?: number;
  maxHeight?: number;
  pricingUsdPerCall?: number;
  pricingUsdPerSec?: number;
  notes?: string;
}

export interface TextGenRequest {
  modelKey?: string;
  system?: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  jsonSchema?: object;
}

export interface TextGenResult {
  text: string;
  raw?: unknown;
}

export interface ImageGenRequest {
  modelKey?: string;
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  steps?: number;
  guidanceScale?: number;
  seed?: number;
  numImages?: number;
  referenceImageUrls?: string[]; // IP-Adapter / ControlNet inputs
  characterRefUrl?: string; // dedicated character lock reference
  styleRefUrl?: string; // dedicated style lock reference
  refStrength?: number; // 0..1
  loraUrls?: string[];
  metadata?: Record<string, unknown>;
}

export interface VideoGenRequest {
  modelKey?: string;
  prompt?: string;
  motionPrompt?: string; // Higgsfield-style motion instruction
  startImageUrl?: string; // image-to-video
  endImageUrl?: string; // interpolation end frame
  referenceImageUrls?: string[];
  durationSec?: number;
  fps?: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
  seed?: number;
  loop?: boolean;
  cameraMovement?: string;
  metadata?: Record<string, unknown>;
}

export type JobStatusKind =
  | "PENDING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export interface JobSubmitResult {
  externalJobId: string;
  status: JobStatusKind;
  /** Sync providers may already have output here */
  outputUrls?: string[];
  raw?: unknown;
}

export interface JobPollResult {
  status: JobStatusKind;
  outputUrls?: string[];
  thumbUrl?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  errorMessage?: string;
  raw?: unknown;
}

export interface AudioGenRequest {
  modelKey?: string;
  text?: string; // for TTS / voiceover / dialogue
  prompt?: string; // for music / SFX
  voiceId?: string; // ElevenLabs voice id or similar
  durationSec?: number;
  language?: string;
  /** Free-form provider knobs (stability, similarity, etc.) */
  options?: Record<string, unknown>;
}

export interface IAIProvider {
  readonly key: string;
  readonly displayName: string;
  readonly capabilities: AICapability[];

  isConfigured(): boolean;
  listModels(): ProviderModel[];

  generateText?(req: TextGenRequest): Promise<TextGenResult>;
  generateImage?(req: ImageGenRequest): Promise<JobSubmitResult>;
  generateVideo?(req: VideoGenRequest): Promise<JobSubmitResult>;
  generateAudio?(req: AudioGenRequest): Promise<JobSubmitResult>;
  pollJob?(externalJobId: string): Promise<JobPollResult>;
}
