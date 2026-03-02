/**
 * normalize-borders.ts
 *
 * Ensures all comic panels have consistent white borders.
 * Checks if the outer pixels are white — if not, adds a white border frame.
 * Skips the cover image (covers are typically full-bleed).
 *
 * Usage:
 *   bun run normalize-borders.ts \
 *     --input ./panels \
 *     --output ./bordered \
 *     [--border-width 8] \
 *     [--border-color "#FFFFFF"] \
 *     [--skip "cover.png"] \
 *     [--threshold 240]
 */

import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, copyFileSync } from "fs";
import { join, resolve, extname } from "path";
import { parseArgs } from "util";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      "border-width": { type: "string" },
      "border-color": { type: "string" },
      skip: { type: "string", short: "s" },
      threshold: { type: "string" },
      quality: { type: "string", short: "q" },
    },
  });

  if (!values.input) {
    console.error("Error: --input is required");
    process.exit(1);
  }

  const skipFiles = new Set(
    (values.skip ?? "cover.png").split(",").map((s) => s.trim()),
  );

  return {
    inputDir: resolve(values.input),
    outputDir: resolve(values.output ?? join(resolve(values.input), "..", "bordered")),
    borderWidth: parseInt(values["border-width"] ?? "6", 10),
    borderColor: values["border-color"] ?? "#FFFFFF",
    skipFiles,
    threshold: parseInt(values.threshold ?? "245", 10),
    quality: parseInt(values.quality ?? "95", 10),
  };
}

async function hasWhiteBorder(imagePath: string, threshold: number): Promise<boolean> {
  const { data, info } = await sharp(imagePath)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const pixels = new Uint8Array(data);

  // Sample 20 pixels along each edge
  const samplePoints = 20;
  let whiteSamples = 0;
  let totalSamples = 0;

  for (let i = 0; i < samplePoints; i++) {
    // Top edge
    const tx = Math.floor((i / samplePoints) * width);
    const tIdx = (0 * width + tx) * channels;
    if (pixels[tIdx] >= threshold && pixels[tIdx + 1] >= threshold && pixels[tIdx + 2] >= threshold) whiteSamples++;
    totalSamples++;

    // Bottom edge
    const bx = Math.floor((i / samplePoints) * width);
    const bIdx = ((height - 1) * width + bx) * channels;
    if (pixels[bIdx] >= threshold && pixels[bIdx + 1] >= threshold && pixels[bIdx + 2] >= threshold) whiteSamples++;
    totalSamples++;

    // Left edge
    const ly = Math.floor((i / samplePoints) * height);
    const lIdx = (ly * width + 0) * channels;
    if (pixels[lIdx] >= threshold && pixels[lIdx + 1] >= threshold && pixels[lIdx + 2] >= threshold) whiteSamples++;
    totalSamples++;

    // Right edge
    const ry = Math.floor((i / samplePoints) * height);
    const rIdx = (ry * width + (width - 1)) * channels;
    if (pixels[rIdx] >= threshold && pixels[rIdx + 1] >= threshold && pixels[rIdx + 2] >= threshold) whiteSamples++;
    totalSamples++;
  }

  // If >75% of edge samples are white, it already has a border
  return (whiteSamples / totalSamples) > 0.75;
}

async function main() {
  const config = parseCliArgs();
  mkdirSync(config.outputDir, { recursive: true });

  const imageExtensions = new Set([".png", ".jpg", ".jpeg"]);
  const imageFiles = readdirSync(config.inputDir)
    .filter((f) => imageExtensions.has(extname(f).toLowerCase()))
    .sort();

  console.log(`Normalizing borders for ${imageFiles.length} images`);
  console.log(`Border: ${config.borderWidth}px ${config.borderColor}`);
  console.log(`Output: ${config.outputDir}\n`);

  for (const file of imageFiles) {
    const inputPath = join(config.inputDir, file);
    const outputPath = join(config.outputDir, file);

    if (config.skipFiles.has(file)) {
      console.log(`  ${file}: skipped (copying as-is)`);
      copyFileSync(inputPath, outputPath);
      continue;
    }

    try {
      const alreadyBordered = await hasWhiteBorder(inputPath, config.threshold);

      if (alreadyBordered) {
        console.log(`  ${file}: already has white border, copying`);
        copyFileSync(inputPath, outputPath);
      } else {
        console.log(`  ${file}: adding ${config.borderWidth}px white border`);
        const metadata = await sharp(inputPath).metadata();
        if (!metadata.width || !metadata.height) throw new Error("No dimensions");

        // Shrink the image slightly to make room for border, keeping same output size
        const innerWidth = metadata.width - (config.borderWidth * 2);
        const innerHeight = metadata.height - (config.borderWidth * 2);

        const ext = extname(file).toLowerCase();
        const bordered = sharp(inputPath)
          .resize(innerWidth, innerHeight, { fit: "fill" })
          .extend({
            top: config.borderWidth,
            bottom: config.borderWidth,
            left: config.borderWidth,
            right: config.borderWidth,
            background: config.borderColor,
          });

        if (ext === ".jpg" || ext === ".jpeg") {
          await bordered.jpeg({ quality: config.quality }).toFile(outputPath);
        } else {
          await bordered.png().toFile(outputPath);
        }
      }
    } catch (err: any) {
      console.error(`  ${file}: ERROR — ${err.message}`);
      copyFileSync(inputPath, outputPath);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
