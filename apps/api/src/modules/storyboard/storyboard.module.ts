import { Module } from "@nestjs/common";
import { StoryboardService } from "./storyboard.service";
import { PromptBuilderService } from "./prompt-builder.service";
import { PromptCompilerService } from "./prompt-compiler.service";
import { CharacterModule } from "../character/character.module";

@Module({
  imports: [CharacterModule],
  providers: [StoryboardService, PromptBuilderService, PromptCompilerService],
  exports: [StoryboardService, PromptBuilderService, PromptCompilerService],
})
export class StoryboardModule {}
