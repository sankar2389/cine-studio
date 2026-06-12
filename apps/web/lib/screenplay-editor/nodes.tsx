/**
 * Custom Lexical nodes for the six screenplay element types.
 *
 * Each node is a subclass of ParagraphNode with a unique type key and a CSS
 * class — the visual rendering (centering, uppercase, indentation) is done
 * in app/globals.css under .screenplay-editor selectors.
 *
 * SceneHeading and Character force their content to uppercase on render via
 * CSS `text-transform: uppercase`. The underlying text is stored as-typed
 * so the cursor doesn't jump.
 */
import {
  $applyNodeReplacement,
  ParagraphNode,
  SerializedParagraphNode,
  Spread,
  LexicalNode,
  EditorConfig,
} from "lexical";
import type { ScreenplayElementType } from "./types";

interface SerializedScreenplayParagraph extends Spread<
  {
    elementType: ScreenplayElementType;
  },
  SerializedParagraphNode
> {}

function makeNode(type: ScreenplayElementType, classNameSuffix: string) {
  class ScreenplayParagraph extends ParagraphNode {
    static getType() {
      return type;
    }

    static clone(node: ScreenplayParagraph) {
      return new ScreenplayParagraph(node.__key);
    }

    createDOM(config: EditorConfig): HTMLElement {
      const dom = super.createDOM(config);
      dom.classList.add("sp-line", `sp-${classNameSuffix}`);
      dom.setAttribute("data-element-type", type);
      return dom;
    }

    updateDOM(
      prev: ParagraphNode,
      dom: HTMLElement,
      config: EditorConfig,
    ): boolean {
      const updated = super.updateDOM(prev, dom, config);
      if (!dom.classList.contains(`sp-${classNameSuffix}`)) {
        dom.classList.add("sp-line", `sp-${classNameSuffix}`);
        dom.setAttribute("data-element-type", type);
      }
      return updated;
    }

    exportJSON(): SerializedScreenplayParagraph {
      return {
        ...super.exportJSON(),
        type,
        elementType: type,
        version: 1,
      };
    }

    static importJSON(
      json: SerializedScreenplayParagraph,
    ): ScreenplayParagraph {
      const node = new ScreenplayParagraph();
      node.setFormat(json.format);
      node.setIndent(json.indent);
      node.setDirection(json.direction);
      return node;
    }
  }
  return ScreenplayParagraph;
}

export const SceneHeadingNode = makeNode("scene-heading", "scene-heading");
export const ActionNode = makeNode("action", "action");
export const CharacterNode = makeNode("character", "character");
export const DialogueNode = makeNode("dialogue", "dialogue");
export const ParentheticalNode = makeNode("parenthetical", "parenthetical");
export const TransitionNode = makeNode("transition", "transition");

export const SCREENPLAY_NODES = [
  SceneHeadingNode,
  ActionNode,
  CharacterNode,
  DialogueNode,
  ParentheticalNode,
  TransitionNode,
];

/** Map an element type to its Node class. Used by the keyboard + auto-detect plugins. */
export function nodeForType(type: ScreenplayElementType): typeof ParagraphNode {
  switch (type) {
    case "scene-heading":
      return SceneHeadingNode as any;
    case "character":
      return CharacterNode as any;
    case "dialogue":
      return DialogueNode as any;
    case "parenthetical":
      return ParentheticalNode as any;
    case "transition":
      return TransitionNode as any;
    case "action":
    default:
      return ActionNode as any;
  }
}

/** Read the element type off a Lexical node, defaulting to "action". */
export function typeOfNode(node: LexicalNode): ScreenplayElementType {
  const t = node.getType();
  switch (t) {
    case "scene-heading":
    case "character":
    case "dialogue":
    case "parenthetical":
    case "transition":
    case "action":
      return t;
    default:
      return "action";
  }
}

/**
 * Replace `oldNode` (a paragraph) with a new ScreenplayParagraph of `type`.
 * After the swap, place the caret at the end of the new node — without this,
 * Lexical defaults the selection to the end of the document, which causes the
 * viewport to jump to the bottom whenever you change element type via the toolbar.
 */
export function replaceWithType(
  oldNode: ParagraphNode,
  type: ScreenplayElementType,
): ParagraphNode {
  const Klass = nodeForType(type) as any;
  const newNode = $applyNodeReplacement(new Klass());
  oldNode.getChildren().forEach((c) => newNode.append(c));
  oldNode.replace(newNode);
  newNode.selectEnd();
  return newNode;
}
