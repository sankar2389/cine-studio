/**
 * Character Bible — structured visual & voice identity for a character.
 * Stored as JSON in Character.visualIdentity.
 *
 * Inspired by moyin-creator's 6-layer identity anchoring and codeywood's
 * "visual consistency contract" but kept small enough to fill in by hand.
 */
export interface CharacterBible {
  face?: {
    refUrls?: string[];
    description?: string; // "Mid-30s, athletic, short black bob, freckles"
    prompt?: string; // canonical fragment auto-injected into image prompts
  };
  wardrobe?: {
    refUrls?: string[];
    description?: string; // "Olive trench coat over white tee, dark jeans, scuffed boots"
    items?: string[]; // ["trench coat", "tee", "jeans", "boots"]
  };
  props?: {
    refUrls?: string[];
    description?: string;
    items?: string[]; // ["leather satchel", "vintage Pentax"]
  };
  lighting?: {
    description?: string; // "Warm golden hour key, soft fill, slight halation"
    keyTone?: string; // "warm" | "cold" | "neutral"
  };
  style?: {
    description?: string; // "Wes Anderson symmetry, muted pastels"
    refUrls?: string[];
  };
  voice?: {
    providerKey?: string; // "elevenlabs"
    modelKey?: string;
    voiceId?: string;
    description?: string; // for picker/UX only
  };
}

/**
 * 5-dimension visual consistency score, adapted from codeywood/SKILL.md.
 * Used to decide whether a new storyboard is "on-model" enough to keep.
 *
 * Each dim is 1-5; mean ≥ 3.0 with no dim < 2 = pass.
 */
export interface VisualConsistencyScore {
  colorTemperature: number;
  exposure: number;
  characterLikeness: number;
  environment: number;
  styleDNA: number;
  meanScore: number;
  pass: boolean;
  notes?: string;
}
