# Review & Re-Roll Panels

## Your Workspace

- `workspace/approved/` — current best version of each panel
- `workspace/generation/prompts/` — the per-panel prompts
- `workspace/spec/current.md` — the production spec
- `workspace/spec/emotional-blueprint.md` — the emotional blueprint
- `workspace/character-references/` — character reference images
- `scripts/generate-panel-with-history.ts` — for re-rolling individual panels

## Review Process

Look at EVERY panel in `workspace/approved/`. For each panel, check:

### 1. Text Correctness (HIGHEST PRIORITY)
- Are ALL captions and speech bubbles present and correct?
- Is any scene description text rendered as visible text? (prompt leak)
- Is any text duplicated?
- Is any text garbled or nonsensical?
- Are speech bubbles attributed to the correct characters?

### 2. Character Consistency
- Does Spool look the same across all panels? (head ratio, segments, color, scarf)
- Does she look like the character reference images?
- Is there only ONE of each character per panel? (check for duplicate Spools)

### 3. Story Accuracy
- Does the panel match the storyboard description?
- Are the right characters present?
- Is the emotional beat landing?

## How to Fix Issues

### Stochastic Issues → RE-ROLL (don't change the prompt)
These are issues that come and go between generations:
- Prompt leaks (scene description rendered as text)
- Garbled/nonsensical text
- Duplicate speech bubbles
- Minor character duplication
- Font style inconsistency

**To re-roll a panel:**
```bash
cd scripts && bun run generate-panel-with-history.ts \
  --prompt-file ../workspace/generation/prompts/PANEL-NAME.md \
  --output ../workspace/approved/PANEL-NAME.png \
  --history-panels ../workspace/approved/cover.png,../workspace/approved/ADJACENT-PANEL.png \
  --size 2K --aspect-ratio 3:2
```

Use the cover + one adjacent panel (the panel before or after) as history. This gives the model style context without overwhelming it.

Generate 2-3 candidates. Pick the best. If none are clean after 3 attempts, note it as a systematic issue.

### Systematic Issues → FIX PROMPT (then re-generate)
These are issues that persist across multiple generations:
- Wrong character design (consistently)
- Missing story element
- Wrong text content (the prompt itself has the wrong words)
- Spatial layout fundamentally wrong

Fix the prompt in `workspace/generation/prompts/`, then re-roll.

## Completion Criteria

**You're done when:**
- Every panel has correct, clean text (no leaks, no duplicates, no garbles)
- Character consistency is acceptable across the set
- All story beats are present

**Write your review to** `workspace/generation/review-and-reroll-report.md` including:
- Per-panel status (pass/fail + reason)
- What was re-rolled and how many attempts
- What was fixed in prompts (if anything)
- Final panel status

**If all panels pass**, write "ALL PANELS APPROVED" at the top of the report.
**If some still have issues after 3 re-roll attempts each**, note them as "ACCEPTED WITH KNOWN FLAWS" and describe the flaws.
