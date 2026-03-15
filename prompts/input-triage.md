# Input Triage

Read EVERYTHING the user has provided in `read_only_data_source/` and organize it for the pipeline.

## Your Workspace

The user's input folder may contain any combination of:
- Markdown files (`.md`, `.mdx`) — writing, blog posts, ideas, background
- Image files — inspiration, style references, character sketches, screenshots
- A special file `ideas.md` — the creative brief (if it exists)
- An `assets/` folder — logo, back page, etc.
- An `inspiration/` folder — reference materials

**Don't assume any specific structure.** Read whatever is there.

## What To Do

### 1. Read Everything
Read every text file. Look at every image. Understand what the user has provided.
Some files might be blog posts (rich background context), some might be creative
briefs, some might be completely unexpected. Read them all.

### 2. Write Rich Context for the Spec Writer
Create `workspace/curated/context-for-spec.md`:

This is the MAIN input for the creative codon. Make it RICH. Include:
- Who is this for? What do they do? What are their values?
- What themes, ideas, and stories emerged from their writing?
- What specific creative direction did they give (if any)?
- What's their voice like? (Quote actual passages from their writing)
- Key metaphors, concepts, and vocabulary they use
- What audience are they trying to reach?
- Any specific characters or story elements they mentioned

**Be thorough.** Extract insights from EVERY text file. Blog posts contain philosophy
and worldview that should inform the character and story. Don't just summarize — pull
out the juicy bits, the turns of phrase, the ideas that spark stories.

### 3. Write Compressed Context for Image Generation
Create `workspace/curated/context-for-nano.md`:
- A COMPRESSED version (under 500 words)
- Focus on visual direction: style, color palette, mood, character appearance
- This is for the image generator which has limited context

### 4. Catalog Reference Images
Create `workspace/curated/reference-catalog.md`:
- List ALL images found in the data source
- For each: filename, what it shows, why it's useful
- Rank by relevance (most useful for this project first)
- Note which would work as style references for image generation (max 6)

### 5. Check Assets
Create `workspace/curated/assets-check.md`:
- Is there a logo for watermarking? Where?
- Any back page image?
- Note paths for downstream use

## Important
- Don't invent creative ideas yet — just organize and compress
- If input is sparse, say so — the next codon will work with whatever we have
- Blog posts are GOLD — they contain the voice, philosophy, and worldview
