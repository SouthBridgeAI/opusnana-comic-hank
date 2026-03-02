/**
 * add-text-overlay.ts
 *
 * Adds deterministic text to images (e.g., "Made by friends at southbridge.ai").
 * Uses sharp to composite text rendered as SVG onto images.
 *
 * Usage:
 *   bun run add-text-overlay.ts \
 *     --input ./panels \
 *     --output ./with-text \
 *     --text "Made by friends at southbridge.ai" \
 *     [--position bottom-left] \
 *     [--font-size 14] \
 *     [--color "#555555"] \
 *     [--opacity 0.8] \
 *     [--skip "cover.png"] \
 *     [--apply-to "cover.png"]
 *
 * By default applies to ALL images. Use --skip to exclude specific files,
 * or --apply-to to ONLY apply to specific files.
 */

import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, copyFileSync } from "fs";
import { join, resolve, extname, basename } from "path";
import { parseArgs } from "util";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      text: { type: "string", short: "t" },
      position: { type: "string", short: "p" },
      "font-size": { type: "string" },
      color: { type: "string" },
      opacity: { type: "string" },
      skip: { type: "string", short: "s" },
      "apply-to": { type: "string" },
      quality: { type: "string", short: "q" },
    },
  });

  if (!values.input || !values.text) {
    console.error("Error: --input and --text are required");
    process.exit(1);
  }

  const inputDir = resolve(values.input);
  if (!existsSync(inputDir)) {
    console.error(`Input directory not found: ${inputDir}`);
    process.exit(1);
  }

  const skipFiles = values.skip
    ? new Set(values.skip.split(",").map((s) => s.trim()))
    : new Set<string>();

  const applyToFiles = values["apply-to"]
    ? new Set(values["apply-to"].split(",").map((s) => s.trim()))
    : null;

  return {
    inputDir,
    outputDir: resolve(values.output ?? join(inputDir, "..", "with-text")),
    text: values.text,
    position: (values.position ?? "bottom-left") as string,
    fontSize: parseInt(values["font-size"] ?? "14", 10),
    color: values.color ?? "#555555",
    opacity: parseFloat(values.opacity ?? "0.8"),
    skipFiles,
    applyToFiles,
    quality: parseInt(values.quality ?? "95", 10),
  };
}

async function addTextOverlay(
  inputPath: string,
  outputPath: string,
  config: ReturnType<typeof parseCliArgs>,
): Promise<void> {
  const metadata = await sharp(inputPath).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error("Could not read image dimensions");
  }

  const padding = Math.round(metadata.width * 0.015);
  const fontSize = Math.round(config.fontSize * (metadata.width / 1200));

  // Create text as SVG
  const escapedText = config.text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  let x: number;
  let y: number;
  let anchor: string;

  switch (config.position) {
    case "bottom-right":
      x = metadata.width - padding;
      y = metadata.height - padding;
      anchor = "end";
      break;
    case "top-left":
      x = padding;
      y = padding + fontSize;
      anchor = "start";
      break;
    case "top-right":
      x = metadata.width - padding;
      y = padding + fontSize;
      anchor = "end";
      break;
    default: // bottom-left
      x = padding;
      y = metadata.height - padding;
      anchor = "start";
  }

  const svgText = Buffer.from(`
    <svg width="${metadata.width}" height="${metadata.height}">
      <style>
        .overlay {
          font-family: 'Helvetica Neue', Arial, sans-serif;
          font-size: ${fontSize}px;
          font-style: italic;
          fill: ${config.color};
          opacity: ${config.opacity};
        }
      </style>
      <text x="${x}" y="${y}" text-anchor="${anchor}" class="overlay">
        ${escapedText}
      </text>
    </svg>
  `);

  const ext = extname(outputPath).toLowerCase();
  const composited = sharp(inputPath).composite([
    {
      input: svgText,
      top: 0,
      left: 0,
      blend: "over",
    },
  ]);

  if (ext === ".jpg" || ext === ".jpeg") {
    await composited.jpeg({ quality: config.quality }).toFile(outputPath);
  } else {
    await composited.png().toFile(outputPath);
  }
}

async function main() {
  const config = parseCliArgs();
  mkdirSync(config.outputDir, { recursive: true });

  const imageExtensions = new Set([".png", ".jpg", ".jpeg"]);
  const imageFiles = readdirSync(config.inputDir)
    .filter((f) => imageExtensions.has(extname(f).toLowerCase()))
    .sort();

  if (imageFiles.length === 0) {
    console.error(`No image files found in ${config.inputDir}`);
    process.exit(1);
  }

  console.log(`Adding text overlay to images`);
  console.log(`Text: "${config.text}"`);
  console.log(`Position: ${config.position}, Size: ${config.fontSize}px`);
  console.log(`Output: ${config.outputDir}\n`);

  for (const file of imageFiles) {
    const inputPath = join(config.inputDir, file);
    const outputPath = join(config.outputDir, file);

    const shouldSkip = config.skipFiles.has(file);
    const shouldApply = config.applyToFiles
      ? config.applyToFiles.has(file)
      : true;

    if (shouldSkip || !shouldApply) {
      console.log(`  ${file}: skipping (copying without text)`);
      copyFileSync(inputPath, outputPath);
      continue;
    }

    try {
      console.log(`  ${file}: adding text overlay...`);
      await addTextOverlay(inputPath, outputPath, config);
    } catch (err: any) {
      console.error(`  ${file}: ERROR — ${err.message ?? err}`);
      copyFileSync(inputPath, outputPath);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
