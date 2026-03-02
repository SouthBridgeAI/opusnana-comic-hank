# Select, Merge & Write Production Spec

You have character candidates, story candidates, visual samples, and diversity reviews. Make decisions and write the production spec.

## Read All Of These

- `workspace/reading-journal.md` — Your (or a previous codon's) deep reading notes
- `workspace/candidates/characters/option-a.md`, `option-b.md`, `option-c.md`
- `workspace/candidates/characters/visual-review.md` — How characters looked when generated
- `workspace/candidates/characters/samples/` — The actual sample images (LOOK at them)
- `workspace/candidates/stories/option-a.md`, `option-b.md`, `option-c.md`
- `workspace/candidates/stories/diversity-reviews.md` — Child and adult perspectives
- `workspace/candidates/stories/wild-card.md` — The unexpected direction
- `workspace/nano-references/` — The images that will be sent to the image generator

Also re-read the original input in `read_only_data_source/` — don't rely only on summaries.

## Part 1: Selection & Merging

Write `workspace/candidates/merged.md`:

1. **Character decision:** Pick the best — or merge elements. Explain why. Weight how well it GENERATED (from the visual review) heavily. A beautiful concept that generates poorly loses to a good concept that generates beautifully.

2. **Story decision:** Pick the best — or merge. Consider the diversity reviews and wild card. Did the child reviewer like it? Did the adult reviewer find depth?

3. **Why is this story worth telling?** Not for the client. For the reader. What will they carry with them?

## Part 2: Write the Production Spec

Write `workspace/spec/current.md`. This is the master document. It must contain EVERYTHING needed to generate the comic.

Structure:
- **Part One:** Who this is for, what it's about, the world
- **Part Two:** Character designs (proportions, colors, accessories, expressions)
- **Part Three:** Supporting cast
- **Part Four:** Strip-by-strip story with panel descriptions AND dialogue
- **Part Five:** Art direction (style, color palette, lighting per strip)

For each strip in Part Four, include:
- What happens in each of the 4 panels
- The EXACT dialogue and captions in quotes
- The emotional beat

## Part 3: Write Generation Prompts

Write per-panel prompt files to `workspace/generation/prompts/`:
- `cover.md` — the cover image (characters, title, setting — NO "Made by friends" text, that's added by a script later)
- `panel-01.md` through `panel-NN.md` (however many strips the story needs)

Each prompt must be completely self-contained. The image generator has no memory.

Every prompt should include:
1. Art style instruction (2x2 grid, hand-drawn, warm colors)
2. **Font instruction** (copy this exactly): "Rounded comic lettering, consistent across all panels. Speech bubbles are white with black text. Caption boxes are pale cream with slightly italicized text."
3. Full character description (don't just say the name — describe what they look like)
4. Scene description for each panel
5. **The actual dialogue and captions** — written as `Speech bubble (Character): "text"` and `Caption: "text"`. The image generator renders these directly into the image. **When multiple characters are in a panel, always specify where the bubble tail points** — e.g., "Speech bubble pointing to Weewoo (the mouse on the left)". Misattributed bubbles are one of the most common generation errors.
6. Mood and lighting

Example:
```
Panel 2 (top-right): The tadpole stands in the doorway, staring up at glowing jars.
Speech bubble (Tadpole): "What's in those jars?"
```

NOT:
```
Panel 2 (top-right): The tadpole stands in the doorway. Leave space for a speech bubble.
```
