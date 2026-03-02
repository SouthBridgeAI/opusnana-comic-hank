# Post-Processing & PDF Assembly

The rig has already run the post-processing pipeline (normalize → border → resize → watermark). Your job is to verify the output and create the final deliverables.

## Your Workspace

- `workspace/post-processed/final/` — Processed panels (from the rig)
- `workspace/approved/` — Original approved panels (for comparison)
- `workspace/spec/current.md` — The spec (for title and author)
- `scripts/` — Processing scripts

## What To Do

### 1. Verify Processed Panels

Check `workspace/post-processed/final/` has all the panels. Compare count with `workspace/approved/`. If any are missing, something went wrong in the pipeline — check each stage directory (normalized, bordered, resized, watermarked) to find where it broke.

Look at one or two panels from `workspace/post-processed/final/` to verify they look correct — right dimensions, visible watermark on non-cover panels, consistent borders.

### 2. Assemble PDF

Read the spec for the comic title. Then:
```bash
cd scripts && bun run assemble-pdf.ts --input ../workspace/post-processed/final --output ../output/comic.pdf --title "[COMIC TITLE]" --author "[AUTHOR]"
```

### 3. Copy Output Panels

```bash
cp workspace/post-processed/final/* output/panels/
```

### 4. Write Summary

Create `output/summary.md` with:
- Comic title and brief description
- Character name and one-line description
- Story summary (2-3 sentences)
- Number of strips, resolution, file sizes
- A note on what makes this comic special

### 5. Create Rerun Package

Create `output/rerun/` with everything someone needs to regenerate:
- Copy `workspace/spec/current.md` → `output/rerun/spec.md`
- Copy `workspace/generation/prompts/*.md` → `output/rerun/prompts/`
- Copy `scripts/` → `output/rerun/scripts/`

Also copy the cover panel to the rerun package (`output/rerun/cover-reference.png`).

Write TWO scripts:

**`output/rerun/regenerate.sh`** — regenerates ALL panels and assembles a PDF. Uses multi-turn chat (`generate-all-panels.ts --use-cover-as-ref`) for full character consistency. Make it executable.

**`output/rerun/fix-panel.sh`** — regenerates specific panels by name. Usage: `./fix-panel.sh panel-07 panel-10`. Uses the cover-reference.png for consistency. After regenerating, re-runs post-processing and PDF assembly so the fix is immediately visible. Make it executable. Example implementation:

```bash
#!/bin/bash
# Fix specific panels: ./fix-panel.sh panel-07 panel-10
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
for panel in "$@"; do
  echo "Regenerating $panel..."
  cd "$SCRIPT_DIR/scripts" && bun run generate-panel.ts \
    --prompt-file "$SCRIPT_DIR/prompts/$panel.md" \
    --output "$SCRIPT_DIR/approved/$panel.png" \
    --reference-images "$SCRIPT_DIR/cover-reference.png" \
    --size 2K --aspect-ratio 3:2
done
echo "Re-running post-processing..."
cd "$SCRIPT_DIR/scripts" && bun run post-process-pipeline.ts \
  --input "$SCRIPT_DIR/approved" --output "$SCRIPT_DIR/post-processed" --scripts-dir .
echo "Assembling PDF..."
cd "$SCRIPT_DIR/scripts" && bun run assemble-pdf.ts \
  --input "$SCRIPT_DIR/post-processed/final" --output "$SCRIPT_DIR/output/comic.pdf" \
  --title "TITLE" --author "AUTHOR"
echo "Done! Check output/comic.pdf"
```

### 6. Verify

- Check `output/comic.pdf` exists, report size
- Count `output/panels/` files
- Look at one panel to verify quality
- Report done
