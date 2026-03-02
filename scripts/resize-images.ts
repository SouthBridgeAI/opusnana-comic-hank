/**
 * resize-images.ts
 *
 * Port of resize_all.sh — Resize all images to uniform dimensions.
 *
 * Usage:
 *   bun run resize-images.ts \
 *     --input ./normalized \
 *     --output ./resized \
 *     [--width 1200] \
 *     [--height 896] \
 *     [--quality 95] \
 *     [--fit cover]
 */

import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, extname } from "path";
import { parseArgs } from "util";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      width: { type: "string", short: "w" },
      height: { type: "string", short: "h" },
      quality: { type: "string", short: "q" },
      fit: { type: "string", short: "f" },
    },
  });

  if (!values.input) {
    console.error("Error: --input directory is required");
    process.exit(1);
  }

  const inputDir = resolve(values.input);
  if (!existsSync(inputDir)) {
    console.error(`Input directory not found: ${inputDir}`);
    process.exit(1);
  }

  return {
    inputDir,
    outputDir: resolve(values.output ?? join(inputDir, "..", "resized")),
    width: parseInt(values.width ?? "1200", 10),
    height: parseInt(values.height ?? "896", 10),
    quality: parseInt(values.quality ?? "95", 10),
    fit: (values.fit ?? "fill") as keyof sharp.FitEnum,
  };
}

async function main() {
  const config = parseCliArgs();

  mkdirSync(config.outputDir, { recursive: true });

  const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);
  const imageFiles = readdirSync(config.inputDir)
    .filter((f) => imageExtensions.has(extname(f).toLowerCase()))
    .sort();

  if (imageFiles.length === 0) {
    console.error(`No image files found in ${config.inputDir}`);
    process.exit(1);
  }

  console.log(`Resizing ${imageFiles.length} images to ${config.width}x${config.height}`);
  console.log(`Fit mode: ${config.fit}`);
  console.log(`Output: ${config.outputDir}\n`);

  for (const file of imageFiles) {
    const inputPath = join(config.inputDir, file);
    const outputPath = join(config.outputDir, file);

    try {
      const metadata = await sharp(inputPath).metadata();
      const currentSize = `${metadata.width}x${metadata.height}`;
      const targetSize = `${config.width}x${config.height}`;

      if (metadata.width === config.width && metadata.height === config.height) {
        // Already correct size, just copy with quality optimization
        console.log(`  ${file}: already ${targetSize}, copying`);
        const ext = extname(file).toLowerCase();
        if (ext === ".jpg" || ext === ".jpeg") {
          await sharp(inputPath).jpeg({ quality: config.quality }).toFile(outputPath);
        } else {
          await sharp(inputPath).png().toFile(outputPath);
        }
      } else {
        console.log(`  ${file}: ${currentSize} → ${targetSize}`);
        const ext = extname(file).toLowerCase();
        const resized = sharp(inputPath).resize(config.width, config.height, {
          fit: config.fit,
        });

        if (ext === ".jpg" || ext === ".jpeg") {
          await resized.jpeg({ quality: config.quality }).toFile(outputPath);
        } else {
          await resized.png().toFile(outputPath);
        }
      }
    } catch (err: any) {
      console.error(`  ${file}: ERROR - ${err.message ?? err}`);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
