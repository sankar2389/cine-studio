export interface SubmitStoryboardJobData {
  storyboardId: string;
  /** Submit input forwarded verbatim to the provider adapter. */
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  numImages?: number;
  referenceImageUrls?: string[];
  characterRefUrl?: string;
  styleRefUrl?: string;
  refStrength?: number;
  seed?: number;
}

export interface PollStoryboardJobData {
  storyboardId: string;
  attempt: number;
}

export interface SubmitVideoJobData {
  videoClipId: string;
  prompt?: string;
  motionPrompt?: string;
  startImageUrl?: string;
  endImageUrl?: string;
  referenceImageUrls?: string[];
  durationSec?: number;
  fps?: number;
  aspectRatio?: string;
  width?: number;
  height?: number;
  cameraMovement?: string;
  seed?: number;
}

export interface PollVideoJobData {
  videoClipId: string;
  attempt: number;
}

export interface StitchScenePrevisJobData {
  sceneId: string;
  userId: string;
}
