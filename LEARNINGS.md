# Too Many Threads — Complete Learnings Document

## Play-by-Play: Everything We Discovered

### Phase 0: Initial Assessment

**Read the full hank**: 8 codons (including a 3-iteration generation loop). Codons: read-and-explore → story-diversity → visualize-candidates → select-merge-spec → story-review → generation-loop(3x) → comic-review → post-processing.

**Read the execution**: The original run produced 14 panels (cover + 13 strips) across 3 generation iterations. An Opus-driven review agent picked the best version of each panel, resulting in a mix: 4 from iter-0, 8 from iter-1, 2 from iter-2.

**First panel review**: Identified 8 issues across 14 panels. Brought in a Codex agent for cross-validation — it caught things we missed, we caught things it missed, and we corrected each other on nuance.

### Phase 0.5: Three-Way Analysis (Hrishi + Claude + Codex)

**What Codex caught that Claude missed:**
- Panel-03 P4: the sign revision doesn't land visually — sign still says "Must Be Fast" when caption says "She revised the listing"
- Panel-11 has TWO prompt-leak captions, not one (second leak in P4: "The visible seam reads as beauty...")
- The `--reference-images` CLI flag is parsed but never used in the multi-turn chat path of `generate-all-panels.ts`
- Post-processing prompt assumes 15 strips (says "panel-01 through panel-15")

**What Claude caught that Codex missed:**
- Systematic pattern: ALL text errors correlate with prompts missing the RENDERING RULES header (5 of 14 prompts)
- Cross-iteration mixing as the PRIMARY cause of style drift (not just the reference image code path)
- The tense fix needed on panel-10 ("has" → "had")

**Where Codex overclaimed:**
- Said "the main generation loop is not actually using the visual reference path it claims" — partially true for `--reference-images` but `--use-cover-as-ref` DOES work implicitly through chat history (cover is generated first, stays in context)

**Where Claude initially got it wrong:**
- Misattributed panel-03's issue to sign ORDER rather than visual payoff (Codex corrected)
- Initially missed the second prompt leak in panel-11 P4

### Phase 1: Prompt Edits + Targeted Regeneration

**Added RENDERING RULES to 5 missing prompts** (02, 04, 07, 09, 11). Template:
```
## RENDERING RULES — READ FIRST
1. ONLY render the EXACT text that appears after "Caption:" or "Speech bubble:" markers
2. Each text appears EXACTLY ONCE. NEVER duplicate.
3. Scene descriptions are INVISIBLE — do NOT render as text
4. ALL characters are INSECTS. NO humans.
5. Caption boxes: pale cream, bold text. Speech bubbles: white, bold black text.
```

**Story improvements made:**
- Sign flip in Strip 3: "Must Be Fast" first → gnats swarm → revised to "Must Be Consistent" (with messy scratched-out handwriting showing real-time learning)
- Strip 1 P3: Spool changed from deflated to MANIC (still spinning furiously, tangled, oblivious, grinning) — the denial break happens in P4, not P3
- Frognu: "round workshop window" → "rectangular doorway" (stopped porthole interpretation). Added "fond and slightly worried — like a neighbor who's been watching all week"
- Ported Frognu character spec from Chronicles (spec-3.md): Sanrio-like, oversized hat, overstuffed bag, huge eyes, baby-chibi proportions

**Regenerated 8 panels via generate-panel.ts** with cover + panel-02 as reference images.

**Key incident: Panel-11 needed 3 attempts.**
- v1: P2 leaked "Moth wince." from parenthetical stage direction `(Moth, the large moth on the left, wincing after testing a repair strand)`
- v2: Stripped parenthetical → P2 duplicated "Ugh. Strong." in two bubbles
- v3: Added "This panel has exactly ONE speech bubble" → clean

**Learning: Parenthetical stage directions in speech bubble specs leak into rendered text.** Strip to bare `(Character): "line"`. Also add explicit bubble count when only one expected.

### Phase 2: Polish Pass

**Issues found by Hrishi on review:**
- Panel-01 P4: Spool looking at a painting on the wall instead of holding a scroll
- Panel-04: Spool drawn too tiny
- Panel-05 P4: Spool hanging upside-down looking happy instead of exhausted
- Panel-06: Art style completely different (kept from original iter-2)
- Panel-10: Font different, Spool different, needs "However" transition
- Panel-11: Caption wording change ("what to do" → "for instructions")

**Fixes applied, then regenerated.**

**Panel-04 pass-2 regression**: Adding "PROMINENT size" language for Spool caused a new duplicate text error ("Then the is wrong" reappeared). Kept pass-1 version instead. **Learning: prompt changes can introduce regressions. Always compare before accepting.**

### Phase 3: Spool Consistency + Cross-Iteration Seams

**Problem identified**: The 8 regenerated panels had consistent Spool (generated with same references), but the 6 kept originals (from different iterations) had different Spool proportions. The seams between new and old panels were visible.

**Solution**: Regenerated ALL remaining kept panels (05, 09, 12, 13) with the same references. Only cover and panel-06 (intentionally different moonlit style) stayed from originals.

**Panel-12 two-Spool bug**: The prompt described Spool doing two sequential actions ("begins to spin... then STOPS"). Generator rendered two separate Spool figures. Fixed with "IMPORTANT: There is only ONE Spool in this panel."

**Panel-13 attribution bug**: Frognu's line and Spool's line rendered on wrong characters. Fixed with LEFT/RIGHT spatial anchoring: "LEFT speech bubble FROM FROGNU... RIGHT speech bubble FROM SPOOL..."

**Font drift on panels 11-13**: Added explicit font anchoring: "FONT: Clean, rounded, bold comic book lettering — NOT thin handwriting or irregular script."

**Tapestry continuity**: Passing panel-10 (storm tapestry) as a 3rd reference image for panels 11-13 helped visual continuity.

**Chat-history approach** (generate-panel-with-history.ts): Sends existing panels as user-turn images, model acknowledges, then generates new panel. Works well for style anchoring. Initial attempt to put images in model turns failed (Gemini thought_signature requirement) — fixed by keeping images in user turns only.

**Frognu cuddliness push**: Made even more baby-like in panel-13: "tiny, extremely cute... head nearly HALF total height... huge round front-facing eyes like a baby animal... the cutest thing in the panel"

### Phase 4: Spool Character Spec Standardization

**Created standardized Spool spec** applied to all 14 prompts. New elements:
- Age: "young-adult, NOT a baby or toddler"
- Head ratio: "30-35%, NOT chibi"
- Limbs: "3 pairs stubby front legs (hands) + 4 pairs prolegs (walking)"
- Scale: "acorn-sized, fits on thimble"
- Consistency: "SAME proportions in every panel of this strip"

### Phase 5: Clean Regen v1 (Text Spec Only)

**14/14 generated, 0 failures.** But Spool consistency was all over the place — baby in some panels, mature in others, yellow-green vs apple-green, wildly different head ratios.

**Finding: Text character specs alone CANNOT control visual consistency.** The model interprets "8 segments, 30-35% head ratio" differently every time based on pose, zoom, emotional context, and accumulated conversation drift.

### Phase 6: Context Dilution Diagnosis

**Built diagnostic tool** (diagnose-chat-context.ts) to map exactly what the model sees at each generation step.

**Key numbers:**
- Turn 0: 5 reference images = 9MB (100% of image context)
- Turn 16 (panel-07): 5 refs + 8 panels = 12 images, refs = 9% of context
- Turn 28 (panel-13): 5 refs + 14 panels = 19 images, refs = 6% of context

**Finding: Reference images get "drowned out" by accumulated generated panels.** The model anchors on RECENT images, not old references. If panel-05 drifts slightly, panel-06 anchors on that drift, and it compounds. This is worldline rot in a multi-turn image generation context.

### Phase 7: Clean Regen v2 (With Reference Injection)

**Modified generate-all-panels.ts** to inject 5 Spool reference images as the first chat message before generating any panels. The model acknowledges the references, then generates.

**Result: Still inconsistent.** The same context dilution problem — by panel 10+, the references are buried under 100MB+ of generated panels.

### Phase 8: Front-Loaded Approach (The Breakthrough)

**Inspired by Hrishi's original workflow**: "What worked was to give it the full set of strips, the character specs, and a few reference images in the first message. Then just say 'Can I please get the first page?'"

**Built generate-frontloaded.ts:**
1. First message: 5 reference images + ALL 14 strip descriptions compiled into one 69K-char context document
2. Per-panel: simple one-line "Please generate strip N" request

**Result: BEST character consistency across all panels.** Spool looks like the same character throughout. The model absorbed everything upfront and maintained it.

**Why it works**: Instead of re-explaining the character in every turn (competing with references for attention), the references are DOMINANT in the initial context. Each per-panel request is tiny (~50 chars), so it doesn't displace the reference images' influence.

**Text issues**: 3 of 14 panels had prompt leaks (scene descriptions rendered as caption text). But character consistency was solved.

### Phase 9: Hybrid Approach

**Built generate-frontloaded-v2.ts**: Same front-loaded context, but per-panel requests now include the EXACT text to render:
```
Please generate strip 07. The ONLY text in this image:
- Speech: "You see the geometry in everything."
- Speech: "You find what's fragile."
- Speech: "You see where to look."
- Speech: "None of you are the problem. My instructions were."
```

**Result: Panel-09 Moth joke FIXED** (was garbled in v3, clean in hybrid). Character consistency maintained.

**Remaining prompt leaks**: Panels 07, 10, 11, 13 still had occasional scene description text rendering. But these are STOCHASTIC, not systematic.

### Phase 10: The Re-Roll Strategy (Final Breakthrough)

**Tested**: Regenerated panels 10 and 11 with ZERO prompt changes. Just re-rolled.

**Result: Both clean on retry.** The prompt leaks that plagued these panels for multiple generations just... weren't there on the next roll.

**Applied to panels 03, 06, 07**: All clean on re-roll. Panel-13: 3 candidates, picked the best.

**THE KEY FINDING: Prompt leaks from image generators are stochastic, not systematic.** The correct hank response is not to rewrite prompts — it's to retry and pick clean results. This is exactly the "best picks" strategy the original hank already uses, just applied to text correctness as well as visual quality.

---

## Organized Learnings

### Architecture

| # | Learning | Impact |
|---|---------|--------|
| A1 | **Front-load context, simplify requests** — send everything (specs + storyboards + references) in one first message, then "Can I get page N?" per panel | Fundamental architecture change to the generation loop |
| A2 | **Character reference images are essential** — text specs alone cannot control visual consistency | Need a reference-image preparation step |
| A3 | **Context dilution drowns references** — by panel 13, references are 6% of image context | Front-loading mitigates this; periodic re-injection could help more |
| A4 | **Hybrid requests work best** — per-panel requests that specify ONLY the text to render (not scene descriptions) reduce prompt leaks | Change per-panel request format |
| A5 | **Re-roll is the fix for stochastic failures** — don't rewrite prompts for occasional text leaks, just retry | Change the review/regen strategy in the generation loop |
| A6 | **Cross-iteration mixing creates style seams** — picking best panels from different generation sessions creates visible inconsistency | Single-session generation is better; re-rolls should use same references |

### Prompt Engineering

| # | Learning | Impact |
|---|---------|--------|
| P1 | **RENDERING RULES header prevents most prompt leaks** — every text error correlated with a missing header | Must be in EVERY prompt |
| P2 | **Parenthetical stage directions leak** — `(Moth, wincing after testing)` renders as text | Strip to bare `(Character): "line"` |
| P3 | **Explicit bubble/caption counts prevent duplication** — "This panel has exactly ONE speech bubble" | Add per-panel counts |
| P4 | **"ONE Spool" language prevents character duplication** — describing sequential actions causes the generator to render multiple figures | Be explicit about character count |
| P5 | **Font anchoring reduces font drift** — "Clean, rounded, BOLD comic lettering — NOT thin handwriting" | Add to art style section |
| P6 | **Spatial attribution prevents speech swap** — "LEFT bubble FROM Frognu, RIGHT bubble FROM Spool" | Use for multi-character dialogue panels |
| P7 | **Scene descriptions with narrative prose leak more** — compositional directions are safer than sentences | Keep scene descriptions minimal and spatial |
| P8 | **"INTACT" / "NOT torn" for tapestry** — the generator defaults to dramatic damage unless told otherwise | Explicit state assertions for key objects |
| P9 | **Prompt changes can introduce regressions** — fixing one thing can break another | Always compare before accepting |

### Character Design

| # | Learning | Impact |
|---|---------|--------|
| C1 | **Text character specs are necessary but not sufficient** — ratios, segment counts, age all specified but still huge variance | Must pair with visual references |
| C2 | **Visual reference images lock in the character** — 5 curated Spool close-ups as reference dramatically improved consistency | Need a "character reference" preparation step |
| C3 | **Cross-comic character continuity needs explicit spec porting** — Frognu went from generic to recognizable by porting 5 specific traits from the Chronicles spec | Maintain a canonical character database |
| C4 | **Emotional context bleeds into character design** — sad scenes make Spool more baby-like, manic scenes more detailed | Explicit "SAME proportions regardless of emotion" language helps |
| C5 | **Cuddlier = more specific** — "baby-like Sanrio/chibi" is more actionable than "cute" for Frognu | Specific proportional language beats adjectives |

### Pipeline & Code

| # | Learning | Impact |
|---|---------|--------|
| T1 | **`--reference-images` was dead code in the chat path** — parsed but never injected into multi-turn chat messages | Fixed in our modified generate-all-panels.ts |
| T2 | **Gemini thought_signature blocks fake model turns** — can't put images in model role to fake conversation history | Use user-turn images + chat.sendMessage() instead |
| T3 | **Chat-history approach works for single-panel regen** — send 2-3 good panels as user messages, model acknowledges, then generate | Good for targeted fixes |
| T4 | **Post-processing prompt had wrong strip count** — said 15 strips instead of 13 | Fix the template |
| T5 | **Watermark needs a logo file in the data source** — the pipeline silently skips if missing | Either provide logo or switch to generated back page |
| T6 | **The rerun bundle is a snapshot** — editing workspace prompts doesn't update the bundle | Source of truth is workspace/generation/prompts/ |

### Story & Creative

| # | Learning | Impact |
|---|---------|--------|
| S1 | **Sign flip ("Fast" → "Consistent") with messy revision** — visually shows character growth on the sign itself | Better story beat |
| S2 | **Manic-not-deflated Spool** — having P3 be denial and P4 be realization gives sharper contrast | Better pacing |
| S3 | **Warmer Frognu framing** — "neighbor who's been watching all week" vs "stranger at window" changes the emotional read | More connected universe feel |
| S4 | **"However, the swamp had..."** — adding the transition word smooths the flow between strips | Small caption fixes compound |
| S5 | **"Nobody asked for instructions"** — stronger than "what to do" for the team-without-direction beat | Word choice matters |

---

## What Needs to Change in the Hank

### 1. Generation Script: Replace with Front-Loaded Approach

**Current**: `generate-all-panels.ts` sends full prompt per panel in multi-turn chat.
**New**: `generate-frontloaded-v2.ts` — front-loads ALL context + references in first message, sends short text-focused requests per panel.

**Changes needed:**
- New script: `generate-frontloaded-v2.ts` (already written and tested)
- Or modify existing `generate-all-panels.ts` to:
  a. Compile all prompts into one context document
  b. Inject reference images in first message
  c. Use short text-focused requests per panel

### 2. New Rig: Character Reference Preparation

**Add a rig step before generation** that prepares character reference images:
- Option A: Curated references from the data source (simplest)
- Option B: Generate a character sheet from the spec, then use as reference
- Option C: Generate the cover first, crop character close-ups, use as references

**Recommended**: Option A — architect provides 3-5 character reference images in the data source. The rig copies them to a known location. The generation script reads them.

### 3. Prompt Standardization

**Every panel prompt must have:**
- RENDERING RULES header (verbatim template)
- Standardized character spec blocks (Spool, Frognu, etc.)
- Font anchoring in art style section
- Stripped parenthetical stage directions
- Explicit bubble/caption counts per panel
- "ONE [character]" language where needed
- Spatial attribution for multi-character dialogue

### 4. Generation Loop Strategy Change

**Current**: Generate 3 iterations, review each, pick best per panel.
**New**:
1. Front-loaded generation (1 iteration)
2. Review for text correctness (automated or agent-driven)
3. Re-roll ONLY panels with text issues (not all panels)
4. Pick from re-rolls
5. Repeat until all panels clean

This changes the loop from "generate everything 3 times and pick" to "generate once, fix what's broken." Much cheaper and preserves cross-panel consistency.

### 5. Review Agent Changes

**The review agent should distinguish:**
- Systematic issues (wrong character design, missing story beat) → fix prompt
- Stochastic issues (prompt leak, garbled text, duplicate bubble) → re-roll

Currently the review treats all issues the same (fix prompt + regen). The stochastic ones should just be re-rolled.

### 6. Post-Processing Fixes

- Fix strip count assumption (13 not 15)
- Consider designed back page instead of watermark overlay
- Verify logo exists before assuming watermark step

### 7. Data Source Requirements

Add to the data source input:
- `character-references/` directory with curated character close-ups
- `assets/logo.png` if watermark desired
- `config.json` with comic title, author, strip count

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| Total panel generations | ~60+ |
| Panels in final comic | 14 |
| Panels from hybrid-v2 run | 9 |
| Panels from targeted re-rolls | 5 (03, 06, 07, 10, 11, 13) |
| Total passes | 3 major + multiple re-rolls |
| Final text error rate | 0/14 (0%) |
| Approaches tested | 5 (per-panel, reference-injected, frontloaded, hybrid, re-roll) |
| Key architectural finding | Front-load context + simple requests + re-roll failures |
| Key character finding | Visual references essential, text specs insufficient alone |
| Key text finding | Prompt leaks are stochastic — retry, don't rewrite |

---

## Missed Details & Addenda

### Tools Created During This Process
- `generate-panel-with-history.ts` — chat-history approach for single-panel regen with style anchoring
- `generate-frontloaded.ts` — front-loaded context + simple requests (v1)
- `generate-frontloaded-v2.ts` — hybrid: front-loaded context + text-focused requests (v2, best approach)
- `diagnose-chat-context.ts` — diagnostic tool mapping context growth across turns
- `spool-standard-spec.md` — canonical character spec reference

### Debugging Techniques That Worked
- **ImageMagick quadrant crops** (`magick panel.png -crop 2x2@ +repage panel-Q%d.png`) for close text inspection. The `-crop 2x2@` syntax was more reliable than percentage-based cropping.
- **Spool comparison strips** — cropping Spool from each panel and laying them side by side revealed consistency issues invisible when viewing full panels
- **MD5 comparison** across pipeline stages (resized → watermarked → final) to diagnose watermark failure
- **Chat context diagnosis** — calculating image MB at each turn to find context dilution

### Generator Quirks Discovered
- **Matryoshka Spool** — the generator once rendered a tiny second Spool head emerging from the top of Spool's main head (panel-03 pass 3)
- **Emotional bleeding** — sad scene descriptions cause the generator to draw characters with baby-like proportions (bigger eyes, rounder head). Manic scenes produce more detailed/mature renderings.
- **Sequential action = multiple characters** — "she spins, then STOPS" rendered as two Spools in different poses
- **Narrative prose = caption text** — any sentence in a scene description that reads like narration will eventually be rendered as a visible caption
- **The generator forgets references over time** — even with multi-turn chat, images from turn 1 lose influence by turn 15+

### What We DIDN'T Try (Future Experiments)
- **Periodic reference re-injection** — re-sending character references every 4-5 panels as "reminder" messages
- **Batch splitting** — generating in 3 batches of 5 panels, each with fresh reference injection
- **Character sheet generation** — dedicated panel of Spool from multiple angles/expressions as a single reference
- **Post-cover character extraction** — auto-cropping Spool from the generated cover and using as reference for remaining panels
- **Style transfer from the Frognu Chronicles** — using result-5 panels as overall art style references (not just character)
- **Different base model** — all testing was on gemini-3.1-flash-image-preview; gemini-2.5-flash-preview-image might behave differently
