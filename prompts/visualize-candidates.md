# Visualize Character Candidates

Sample images have been generated for each character candidate by the rig setup.

## What To Do

1. **Look at EVERY sample image** in `workspace/candidates/characters/samples/`. If a `_proxy/` subfolder exists inside each option's directory, read from there instead (these are compressed versions safe for your API). Read each image file.

2. **Also look at the original inspiration images** in `read_only_data_source/inspiration/` — compare the generated samples against the style references the user provided. Are they in the right aesthetic neighborhood?

3. **Write your visual review** to `workspace/candidates/characters/visual-review.md`:

For each character option (option-a, option-b, option-c):
- Does the generated character match the written description?
- How does it compare to the inspiration images' style?
- The Plush Toy Test: is it huggable? Round? Simple?
- Are the proportions right? (Big head, big eyes, small body)
- Is the style consistent across poses?
- What works brilliantly?
- What doesn't work?
- Would this character sustain 15 strips without getting boring?

4. **Rank them** — which character GENERATES best? A great concept that generates poorly is worse than a good concept that generates beautifully. The image generator is the bottleneck, not the writing.

Keep this focused and honest. The next codon makes the final decision.
