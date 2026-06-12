import { Injectable } from "@nestjs/common";
import type { Character } from "@prisma/client";
import type { CharacterBible } from "@cine-studio/shared-ai";

/**
 * CharacterBibleService — turns a Character row (with `visualIdentity` JSON)
 * into a prompt fragment to inject into image/video generation.
 *
 * Output is intentionally compact — image models start losing fidelity past
 * ~80 words per character, so we cap each character's block at ~40 words.
 */
@Injectable()
export class CharacterBibleService {
  bible(character: Character): CharacterBible {
    return (character.visualIdentity as CharacterBible | null) ?? {};
  }

  /**
   * Build a prompt fragment for a single character.
   * Uses `face.prompt` if explicitly set, else composes from face/wardrobe/props.
   */
  promptFragment(character: Character): string {
    const bible = this.bible(character);
    if (bible.face?.prompt)
      return `${character.name}: ${bible.face.prompt}`.trim();

    const parts: string[] = [character.name];
    if (bible.face?.description) parts.push(bible.face.description);
    if (character.visualPromptSeed && !bible.face?.description)
      parts.push(character.visualPromptSeed);
    if (bible.wardrobe?.description)
      parts.push(`wearing ${bible.wardrobe.description}`);
    if (bible.props?.items?.length)
      parts.push(`with ${bible.props.items.slice(0, 3).join(", ")}`);
    return parts.filter(Boolean).join(", ");
  }

  /**
   * Aggregate reference URLs across face/wardrobe/style for an image gen call.
   * Returns the first 4 (most image models accept 1-4 refs at most).
   */
  referenceUrls(character: Character): string[] {
    const bible = this.bible(character);
    const urls: string[] = [];
    if (character.visualRefUrl) urls.push(character.visualRefUrl);
    urls.push(...(bible.face?.refUrls ?? []));
    urls.push(...(bible.wardrobe?.refUrls ?? []));
    urls.push(...(bible.style?.refUrls ?? []));
    return Array.from(new Set(urls)).slice(0, 4);
  }

  /** Build the lighting hint shared across all shots in a project (last one wins). */
  lightingHint(characters: Character[]): string | undefined {
    for (let i = characters.length - 1; i >= 0; i--) {
      const l = this.bible(characters[i]).lighting?.description;
      if (l) return l;
    }
    return undefined;
  }
}
