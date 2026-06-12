# 12 — Character Bible

A structured per-character visual & voice identity that the prompt compiler injects into every storyboard generation. Borrowed from moyin-creator's "6-layer identity anchoring" and codeywood's "visual consistency contract".

## Why

Our V0 stored character refs as a single URL on `Character.visualRefUrl`. Storyboards drifted across shots because the model only saw the URL once, with no structure around it. The Bible gives every prompt:

- A reusable face description + reference images
- Wardrobe + props that follow the character across scenes
- A lighting hint and a "style DNA" the cinematographer would call the look
- A voice ID for downstream TTS

The shape is JSON so you can extend it (e.g. add `accent`, `walkCycle`, `bodyType`) without a migration.

## Data model

`Character.visualIdentity Json?` holds a [`CharacterBible`](../libs/shared/ai/src/character-bible.ts) object:

```ts
{
  face?: { refUrls?: string[]; description?: string; prompt?: string }
  wardrobe?: { refUrls?: string[]; description?: string; items?: string[] }
  props?: { refUrls?: string[]; description?: string; items?: string[] }
  lighting?: { description?: string; keyTone?: 'warm'|'cold'|'neutral' }
  style?: { description?: string; refUrls?: string[] }
  voice?: { providerKey?: string; modelKey?: string; voiceId?: string; description?: string }
}
```

Plus three top-level columns on `Character`:

- `voiceProvider` (default: `'elevenlabs'`)
- `voiceModelKey` (default: `'eleven_multilingual_v2'`)
- `voiceId` — denormalized for fast lookup during audio gen

## How it's used

[`CharacterBibleService`](../apps/api/src/modules/character/character-bible.service.ts) provides:

| Method                      | Purpose                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `bible(character)`          | Typed accessor; returns `{}` if unset                                                                       |
| `promptFragment(character)` | Compact phrase: `"ANA: mid-30s athletic, short black bob, wearing olive trench coat, with leather satchel"` |
| `referenceUrls(character)`  | Up to 4 deduped ref URLs (face + wardrobe + style) for IP-Adapter                                           |
| `lightingHint(characters)`  | Last-set lighting wins across the scene's characters (CSS-cascade style)                                    |

The [`PromptCompilerService`](../apps/api/src/modules/storyboard/prompt-compiler.service.ts) calls these in its `SUBJECT` and `STYLE` layers.

## API

| Method | Path                                          | Notes                                                                                         |
| ------ | --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| GET    | `/projects/:pid/characters/:id/bible/preview` | Returns `{ promptFragment, referenceUrls, bible }` — what would be injected                   |
| PUT    | `/projects/:pid/characters/:id/bible`         | Replace the whole bible JSON (pass `null` to clear). Body: `{ bible: {...} }` or just `{...}` |
| PATCH  | `/projects/:pid/characters/:id`               | Standard field update (description, age, voiceId, etc.)                                       |

## Web UI

[Breakdown page](<../apps/web/app/(app)/projects/[slug]/breakdown/page.tsx>) — each character row has a **Bible** button that opens a modal editor with:

- Face / wardrobe / props / lighting / style description fields
- Three drag-drop file inputs (face ref, wardrobe ref, style ref) — each uploads to MinIO and stores the URL in the bible
- Voice picker populated from ElevenLabs' voice list

Characters with a populated bible get a small **BIBLE** badge in the list.

## Roadmap

- **Visual consistency scorer** — after each storyboard generation, score the result against the bible's face/style refs (the `VisualConsistencyScore` type in `libs/shared/ai` is already defined). Regenerate automatically if the score is below threshold.
- **Auto-extract from screenplay** — when the breakdown runs, populate at least `face.description` from the screenplay's first character introduction (typically `ANA, 28, types furiously` → infer age + activity).
- **Bible from refs** — pick an image, run Claude/GPT-vision to fill in face/wardrobe/lighting descriptions.
