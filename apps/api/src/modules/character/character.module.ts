import { Module } from "@nestjs/common";
import { CharacterService } from "./character.service";
import { CharacterBibleService } from "./character-bible.service";

@Module({
  providers: [CharacterService, CharacterBibleService],
  exports: [CharacterService, CharacterBibleService],
})
export class CharacterModule {}
