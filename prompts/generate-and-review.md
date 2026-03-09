# Generate Panels & Art Review

The rig has just generated a set of comic panels from your prompts. Your job is to
review them against the spec AND the emotional blueprint, then improve prompts for
the next iteration.

## Your Workspace

- `workspace/spec/current.md` — The production spec
- `workspace/spec/emotional-blueprint.md` — Intended emotion per strip
- `workspace/generation/prompts/` — The prompt files used for generation
- `workspace/generation/iteration-*/panels/` — Generated panel images

## What To Do

### 1. Find the Latest Iteration
Look in `workspace/generation/` for the highest-numbered iteration directory.

### Image Size Note
The full-resolution panel images may be too large to read directly. Check if a
`_proxy/` folder exists inside the panels directory — if it does, **read images
from `_proxy/` instead**. These are compressed versions at the same resolution
that your API can handle. The full-resolution originals are preserved for the
final output. When writing your review, refer to panels by their original names
(e.g., "panel-01.png") even if you read from `_proxy/panel-01.jpg`.

### 2. Review Every Panel — READ EVERY IMAGE

For each panel, **actually look at the image file** (don't skip any!) and evaluate:

**HARD FAIL criteria (any of these = NEEDS_WORK):**
- Character floating in air or in an impossible position
- Speech bubble pointing to wrong character, nobody, or ambiguously between
  two characters. Check EVERY bubble tail — it must clearly point to the speaker.
- Same text appearing twice in the panel — this is ALWAYS a fail, never an
  "echo" or "emphasis." If the same words appear twice, it's a generation error.
- Text that is garbled or unreadable
- Wrong character in the scene (human in non-human world, wrong species)
- Panels appear to be in wrong order (story reads out of sequence)
- ANY branding text like "Made by friends at..." or "A Southbridge Comic" that
  wasn't in the prompt — THIS SHOULD NOT BE IN THE IMAGE
- The glowing amber thread/needle is MISSING in a scene where the character is
  supposed to be working/repairing
- A panel that should have dialogue/captions has NO TEXT AT ALL — if the prompt
  specified speech bubbles or captions and the generated image is silent, that's
  a HARD FAIL. Our pipeline does NOT add text in post-processing.

**QUALITY checks (flag but may still PASS):**
- Character proportions inconsistent with other panels
- Character looks like a different AGE or SPECIES than in other panels — if the
  main character is a cub in strip 1 but looks adult in strip 10, that's a problem
  even if the "same character" is technically there. Compare against the cover.
- Art style shifts noticeably (more realistic, different linework, different palette)
- Color palette shifts (too warm, too cool, too dark, too bright)
- Emotional expression doesn't match the emotional blueprint
- Supporting character design differs from previous appearances
- Composition feels cramped or poorly balanced
- Background/environment doesn't match the spec's world description

### 3. Check Against Emotional Blueprint

For each strip, read `workspace/spec/emotional-blueprint.md` and ask:
- Does the generated panel evoke the INTENDED emotion?
- Is the key moment (identified in the blueprint) visually strong?
- Does the visual mood match what was planned?

If not, note specifically what's wrong and how to fix it in the prompt.

### 4. Write Your Review
Write `workspace/generation/iteration-N/review.md`:

```
## panel-NN.png
**Verdict:** PASS / NEEDS_WORK
**Intended emotion:** [from blueprint]
**Actual emotional read:** [what you actually feel looking at it]
**What works:** [specific positives]
**Issues:** [specific problems — be PRECISE]
**Thread/needle visible?** YES / NO / BARELY
**Prompt update needed:** [yes/no, and EXACTLY what to change]
```

### 5. Update Prompts for Next Iteration

For ANY panel that NEEDS_WORK, update its prompt file in `workspace/generation/prompts/`:

When fixing prompts, be MORE SPECIFIC about what went wrong:
- If text was duplicated: add "CRITICAL: Each caption must appear EXACTLY ONCE"
- If thread was missing: add "The glowing amber thread is the BRIGHTEST element
  in this panel — it must be clearly visible, trailing from the needle"
- If character was wrong: add "CRITICAL: NO humans. All characters are animals."
- If branding appeared: add "DO NOT include any watermark, branding, or attribution text"
- If emotion was wrong: add "EMOTIONAL TARGET: [specific feeling from blueprint]"

### 6. Pick Best Panels & Update Approved Directory

Compare across all iterations. For each panel, copy the best version to
`workspace/approved/`. Document your choices in `workspace/generation/best-picks.md`.

## Key Rules

- **Actually read every image.** Don't assume based on the prompt — check the output.
- **The signature tool matters.** If the character's key prop is missing when they should
  be working, that's a FAIL.
- **No generated branding.** Any "Made by..." text in a non-cover panel is a FAIL.
- **Be specific in feedback.** "It doesn't look right" is useless. "Tam has front arms
  but the spec says no front legs" is useful.
- **Be conservative with prompt changes.** Later iterations can REGRESS. If a panel was
  PASS in the previous iteration, DON'T change its prompt unless there's a specific
  problem. A small "improvement" to a working prompt can break what was good.
- **Accept generator limitations.** If an issue persists across 2+ iterations despite
  prompt fixes (e.g., the generator keeps adding front arms), ACCEPT it and PASS the
  panel if it's otherwise good. Don't waste iterations fighting the generator's biases.
- **Prefer iteration 1 over iteration 2 when quality is similar.** Iteration 2 often
  introduces regressions. When in doubt, keep the earlier version.
