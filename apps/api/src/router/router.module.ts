import { Module } from "@nestjs/common";
import { RouterModule as NestRouterModule } from "@nestjs/core";

import { AuthModule } from "@modules/auth/auth.module";
import { AuthController } from "@modules/auth/auth.controller";
import { ProjectModule } from "@modules/project/project.module";
import { ProjectController } from "@modules/project/project.controller";
import { ScreenplayModule } from "@modules/screenplay/screenplay.module";
import { ScreenplayController } from "@modules/screenplay/screenplay.controller";
import { SceneModule } from "@modules/scene/scene.module";
import { SceneController } from "@modules/scene/scene.controller";
import { BreakdownModule } from "@modules/breakdown/breakdown.module";
import { BreakdownController } from "@modules/breakdown/breakdown.controller";
import { CharacterModule } from "@modules/character/character.module";
import { CharacterController } from "@modules/character/character.controller";
import { ShotModule } from "@modules/shot/shot.module";
import { ShotController } from "@modules/shot/shot.controller";
import { StoryboardModule } from "@modules/storyboard/storyboard.module";
import { StoryboardController } from "@modules/storyboard/storyboard.controller";
import { VideoModule } from "@modules/video/video.module";
import { VideoController } from "@modules/video/video.controller";
import { AudioModule } from "@modules/audio/audio.module";
import { AudioController } from "@modules/audio/audio.controller";
import { LocationModule } from "@modules/location/location.module";
import { LocationController } from "@modules/location/location.controller";
import { ContactModule } from "@modules/contact/contact.module";
import { ContactController } from "@modules/contact/contact.controller";
import { TaskModule } from "@modules/task/task.module";
import { TaskController } from "@modules/task/task.controller";
import { CallSheetModule } from "@modules/callsheet/callsheet.module";
import { CallSheetController } from "@modules/callsheet/callsheet.controller";
import { MediaModule } from "@modules/media/media.module";
import { MediaController } from "@modules/media/media.controller";
import { NleExportModule } from "@modules/export/nle-export.module";
import { NleExportController } from "@modules/export/nle-export.controller";
import { DemoModule } from "@modules/demo/demo.module";
import { DemoController } from "@modules/demo/demo.controller";
import { AIModule } from "@modules/ai/ai.module";
import { AIWorkerModule } from "@modules/ai-worker/ai-worker.module";
import { HealthModule } from "@modules/health/health.module";

@Module({
  imports: [
    AuthModule,
    ProjectModule,
    ScreenplayModule,
    SceneModule,
    BreakdownModule,
    CharacterModule,
    ShotModule,
    StoryboardModule,
    VideoModule,
    AudioModule,
    LocationModule,
    ContactModule,
    TaskModule,
    CallSheetModule,
    MediaModule,
    NleExportModule,
    DemoModule,
    AIModule,
    AIWorkerModule,
    HealthModule,
    NestRouterModule.register([]),
  ],
  controllers: [
    AuthController,
    ProjectController,
    ScreenplayController,
    SceneController,
    BreakdownController,
    CharacterController,
    ShotController,
    StoryboardController,
    VideoController,
    AudioController,
    LocationController,
    ContactController,
    TaskController,
    CallSheetController,
    MediaController,
    NleExportController,
    DemoController,
  ],
})
export class RouterModule {}
