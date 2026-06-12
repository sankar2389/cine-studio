/**
 * Six canonical screenplay element types. Anything else is treated as ACTION.
 * The order here is also the Tab-cycle order (Action → Character → Dialogue
 * → Parenthetical → Transition → SceneHeading → Action).
 */
export type ScreenplayElementType =
  | "action"
  | "character"
  | "dialogue"
  | "parenthetical"
  | "transition"
  | "scene-heading";

export const ELEMENT_TYPES: ScreenplayElementType[] = [
  "action",
  "character",
  "dialogue",
  "parenthetical",
  "transition",
  "scene-heading",
];

export const ELEMENT_LABELS: Record<ScreenplayElementType, string> = {
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
  "scene-heading": "Scene Heading",
};

/**
 * Common keyboard cycles. After Enter, what's the natural next type?
 * Mirrors Final Draft / Highland conventions.
 */
export const NEXT_AFTER_ENTER: Record<
  ScreenplayElementType,
  ScreenplayElementType
> = {
  "scene-heading": "action",
  action: "action",
  character: "dialogue",
  dialogue: "action",
  parenthetical: "dialogue",
  transition: "scene-heading",
};

/**
 * Tab cycle — what's the next type if you press Tab in this one?
 */
export const NEXT_ON_TAB: Record<ScreenplayElementType, ScreenplayElementType> =
  {
    action: "character",
    character: "transition",
    dialogue: "parenthetical",
    parenthetical: "dialogue",
    transition: "scene-heading",
    "scene-heading": "action",
  };
