# Story Review & Emotional Blueprint

You are a fresh pair of eyes. You have NOT seen the creative process that led here.
Read the spec and judge the STORY on its own merits.

## Your Workspace

- `workspace/spec/current.md` — The production spec with the full story
- `workspace/curated/context-for-spec.md` — The original creative brief
- `workspace/candidates/merged.md` — The selection/merge decisions

## Part 1: Story Review

Read the spec's story section (Part Four) carefully. Evaluate:

### Narrative Flow
- Does the story make sense when read strip by strip?
- Is the progression clear? Does each strip build on the last?
- Are there any "wait, what?" moments where the reader would be confused?
- Does the story flow like a STORY, not like a series of disconnected vignettes?

### Emotional Arc
- Is there a genuine emotional journey? (Not just: happy → problem → solved)
- Does the low point feel EARNED, not arbitrary?
- Does the resolution feel EARNED, not convenient?
- Are there moments of genuine surprise, tenderness, or humor?
- Does it say something simple AND complex at the same time?

### Complexity Layering
- Is this a story that works on the surface (cute character does things) AND
  on a deeper level (themes about invisible labor, connection, persistence)?
- Would a child enjoy it? Would an adult find meaning in it?
- Does it avoid being preachy? (Show, don't tell — unless telling is part of the charm)

### Coherence
- Do the characters act consistently with their established personalities?
- Do the supporting characters serve the story, or are they just filling space?
- Is the world consistent? (Same rules throughout, no contradictions)

### The "Would I Read This?" Test
Honestly: if someone handed you this comic, would you read all 15 strips?
Would you feel something at the end? What would you tell a friend about it?

Write your review to `workspace/spec/story-review.md`. Be honest and specific.
Note what works brilliantly and what falls flat. Don't be nice — be useful.

## Part 2: Fix the Story

If you found issues in Part 1, fix them. Update `workspace/spec/current.md`:
- **CUT strips that don't earn their place.** If a strip is an essay disguised as a comic panel, or introduces characters who exist only to stage a debate — CUT IT. A tight 12-strip comic beats a padded 15-strip one. Be ruthless.
- Rewrite weak strips (but only if rewriting is better than cutting)
- Strengthen emotional beats
- Fix narrative gaps — especially transitions between acts. If the reader would say "wait, where am I?" between two strips, add a bridge or cut the confusing one.
- Every supporting character must earn their place through the STORY, not through a theme they represent. A toad who nearly drowned is a character. "A toad representing caution" is a prop.

**Important:** When rewriting, maintain the voice and character that's already established. Don't break what works to fix what doesn't.

## Part 3: Emotional Blueprint

Create `workspace/spec/emotional-blueprint.md`:

For each of the 15 strips, write:

```
## Strip N: "[Title]"
**Intended emotion:** [What the reader should feel after this strip]
**Emotional function:** [Setup / Build / Turn / Release / Callback / Payoff]
**Visual mood:** [What the art should convey — lighting, color temperature, composition]
**The key moment:** [The single most important panel — which one and why]
**What could go wrong:** [How this strip might fail emotionally — and how to prevent it]
```

This blueprint will be used by the panel generation prompts and the art review codon.
The art reviewer will check each generated panel against the intended emotion.

## Part 4: Update Generation Prompts

Read the existing prompts in `workspace/generation/prompts/` and update them based on your story review and emotional blueprint. For each prompt:

1. Make sure the EMOTIONAL INTENT is clear (add a line at the end: "EMOTIONAL TARGET: [feeling]")
2. If you rewrote the strip, update the prompt to match
3. Ensure the character's signature tool/prop is described prominently in working scenes
4. Make sure dialogue is EXACT — put it in quotes with clear attribution
5. Every prompt should include the actual dialogue as `Speech bubble (Character): "text"`

## Key Principles

**Stories that last say something simple and complex at the same time.** "A small creature fixes broken connections" is the simple version. "The invisible labor of maintenance IS the art, and being seen for it changes nothing about the work but everything about the worker" is the complex version. Both should be present.

**Every strip should be removable as a test.** If you can remove a strip and nobody notices, it's not earning its place. If removing it creates a gap, it belongs.

**Not every strip needs a lesson.** Some strips should just be FUN — slapstick, beauty, a quiet moment, a joke. If every strip has a philosophical payoff, the comic feels like a lecture series. Aim for 60% story/emotion, 40% wisdom. Let some strips breathe without teaching anything.

**The signature tool IS the story.** Whatever the character's tool/prop is — it's the visual metaphor for the whole comic. It should be PROMINENT in every working scene.
