// Shared API/DTO types — re-exports from Prisma + frontend-friendly shapes.
export type {
  User,
  Project,
  ProjectMember,
  Screenplay,
  Scene,
  Character,
  BreakdownElement,
  SceneBreakdown,
  Shot,
  Storyboard,
  VideoClip,
  Location,
  Contact,
  Task,
  CallSheet,
  MediaAsset,
  AIProvider,
  AIModel,
  AIJob,
  UserRole,
  ProjectType,
  ProjectStatus,
  ScreenplayFormat,
  SceneIntExt,
  SceneTimeOfDay,
  BreakdownCategory,
  ShotType,
  CameraAngle,
  CameraMovement,
  GenerationStatus,
  VideoClipSource,
  ContactType,
  TaskStatus,
  TaskPriority,
  MediaKind,
  AICapability,
  AIJobKind,
} from "@prisma/client";

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; name: string; role: string };
}

export interface ProviderCatalogEntry {
  key: string;
  displayName: string;
  capabilities: string[];
  isConfigured: boolean;
  models: {
    modelKey: string;
    displayName: string;
    capability: string;
    supportsRefImage?: boolean;
    supportsMotion?: boolean;
    maxDurationSec?: number;
  }[];
}
