# Front-Loaded Panel Generation

The rig just ran `generate-frontloaded-v2.ts`, which:
1. Compiled ALL panel prompts into one context document
2. Injected character reference images from `workspace/character-references/`
3. Generated each panel with short text-focused requests
4. Saved panels to `workspace/generation/iteration-N/panels/`

## Your Job

1. **Check if the generation succeeded.** Look at `workspace/generation/` for the latest `iteration-N` directory. Check its `metadata.json` for success/failure counts.

2. **If any panels failed to generate**, note them. The re-roll loop will handle them.

3. **Copy all generated panels to `workspace/approved/`** as the initial set:
   ```bash
   cp workspace/generation/iteration-*/panels/*.png workspace/approved/
   ```

4. **Prepare character references for re-rolling.** If `workspace/character-references/` doesn't exist yet but the cover looks good, crop Spool from the cover and save as a reference:
   ```bash
   cd scripts && magick ../workspace/approved/cover.png -crop 50%x50%+25%+25% +repage ../workspace/character-references/spool-from-cover.png
   ```

5. **Write a brief generation report** to `workspace/generation/generation-report.md` noting: how many panels generated, which (if any) failed, overall quality assessment.

## Important Notes

- The front-loaded approach gives the best character consistency because ALL context is absorbed before any generation begins
- Each per-panel request included ONLY the text to render (captions + speech bubbles), NOT scene descriptions
- Text prompt leaks are STOCHASTIC — the same prompt will sometimes leak scene descriptions and sometimes not
- The review-and-reroll loop (next step) will handle any text issues
