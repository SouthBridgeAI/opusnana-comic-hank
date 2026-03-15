# Post-Processing & PDF Assembly

The generation loop is complete. You have approved panels. Time to finish the comic.

## Your Workspace

- `workspace/approved/` — Best version of each panel
- `workspace/spec/current.md` — The spec (for title and author)
- `read_only_data_source/assets/` — Optional logo and back page
- `scripts/` — Processing scripts

## Step-by-Step Process

### 1. Verify Approved Panels

Check `workspace/approved/` has ALL expected panels:
- `cover.png`
- `panel-01.png` through `panel-15.png`

That's 16 files. If any are missing, check `workspace/generation/iteration-*/panels/`
for alternatives and copy the best one to `workspace/approved/`.

### 2. Normalize Colors

```bash
cd scripts && bun run normalize-images.ts --input ../workspace/approved --output ../workspace/post-processed/normalized
```

### 3. Normalize Borders

Ensure all panels (except cover) have consistent white borders:
```bash
cd scripts && bun run normalize-borders.ts --input ../workspace/post-processed/normalized --output ../workspace/post-processed/bordered --skip "cover.png"
```

### 4. Resize to Uniform Dimensions

```bash
cd scripts && bun run resize-images.ts --input ../workspace/post-processed/bordered --output ../workspace/post-processed/resized --width 1200 --height 896
```

### 4. Add Watermark (if logo exists)

Check if `read_only_data_source/assets/logo.png` exists.

**If logo exists:**
```bash
cd scripts && bun run watermark-images.ts --input ../workspace/post-processed/resized --output ../workspace/post-processed/watermarked --logo ../read_only_data_source/assets/logo.png --skip "cover.png" --opacity 0.6
```

**VERIFY THE WATERMARK:** After running, look at one watermarked panel image
(e.g., `workspace/post-processed/watermarked/panel-01.png`). Check the bottom-left
corner — the logo should be visibly present. If it's invisible, re-run with higher
opacity (0.8).

**If no logo:** Copy resized to watermarked:
```bash
cp -r workspace/post-processed/resized/* workspace/post-processed/watermarked/
```

### 5. Add Text Overlay (deterministic branding)

Check if `read_only_data_source/ideas.md` or the spec mentions any branding text
to add to the cover (e.g., "Made by friends at example.com"). If so, add it to the
COVER ONLY using the text overlay script:

```bash
cd scripts && bun run add-text-overlay.ts --input ../workspace/post-processed/watermarked --output ../workspace/post-processed/final --text "[BRANDING TEXT from spec or ideas]" --position bottom-left --font-size 14 --color "#555555" --apply-to "cover.png"
```

If there's no branding text to add, just copy watermarked to final:
```bash
cp -r workspace/post-processed/watermarked/* workspace/post-processed/final/
```

### 6. Assemble PDF

Read the spec for the title and author:
```bash
cd scripts && bun run assemble-pdf.ts --input ../workspace/post-processed/final --output ../output/comic.pdf --title "[COMIC TITLE from spec]" --author "[AUTHOR from input]"
```

### 7. Copy Output Panels

```bash
cp workspace/post-processed/final/* output/panels/
```

### 8. Write Summary

Create `output/summary.md` with:
- Comic title and brief description
- Character name and description
- Story summary (2-3 sentences)
- Number of strips, resolution, file sizes
- Generation details (model used, iterations, panels regenerated)

### 9. Create Rerun Package

Create `output/rerun/` — a self-contained folder that lets someone edit the spec and regenerate the comic without running the full Hank.

```bash
mkdir -p output/rerun
```

Copy into `output/rerun/`:
- The current spec (`workspace/spec/current.md` → `output/rerun/spec.md`)
- The emotional blueprint (`workspace/spec/emotional-blueprint.md` → `output/rerun/emotional-blueprint.md`)
- All generation prompts (`workspace/generation/prompts/*.md` → `output/rerun/prompts/`)
- The scripts directory (copy `scripts/` → `output/rerun/scripts/`)
- The nano reference images (`workspace/nano-references/` → `output/rerun/nano-references/` if exists)

Then write `output/rerun/regenerate.sh`:
```bash
#!/bin/bash
# Regenerate comic from edited spec/prompts
# Edit the prompts in ./prompts/ then run this script

set -e
SCRIPTS="./scripts"
cd "$SCRIPTS" && bun install --frozen-lockfile 2>/dev/null || bun install && cd ..

echo "Generating panels..."
cd scripts && bun run generate-all-panels.ts --prompts-dir ../prompts --output-dir ../generated --size 2K --aspect-ratio 3:2 --use-cover-as-ref && cd ..

echo "Normalizing..."
cd scripts && bun run normalize-images.ts --input ../generated/iteration-0/panels --output ../normalized && cd ..

echo "Resizing..."
cd scripts && bun run resize-images.ts --input ../normalized --output ../resized --width 1200 --height 896 && cd ..

echo "Assembling PDF..."
cd scripts && bun run assemble-pdf.ts --input ../resized --output ../comic.pdf --title "EDIT THIS TITLE" && cd ..

echo "Done! Output: comic.pdf"
```

Make the script executable: `chmod +x output/rerun/regenerate.sh`

### 10. Final Verification

- Check `output/comic.pdf` exists and report its size
- Count files in `output/panels/`
- Look at one panel from `output/panels/` to verify it looks correct
- Report total output
