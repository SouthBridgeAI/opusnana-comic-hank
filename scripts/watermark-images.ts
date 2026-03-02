/**
 * watermark-images.ts
 *
 * Port of add_watermarks.sh — Adds a logo watermark to comic panels.
 * Uses a Screen-like blend (lightens). Skips the cover image.
 *
 * Usage:
 *   bun run watermark-images.ts \
 *     --input ./normalized \
 *     --output ./watermarked \
 *     --logo ./assets/logo.png \
 *     [--opacity 0.4] \
 *     [--position bottom-left] \
 *     [--logo-width-ratio 0.04] \
 *     [--padding-ratio 0.017] \
 *     [--skip cover.png]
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
      logo: { type: "string", short: "l" },
      opacity: { type: "string" },
      position: { type: "string" },
      "logo-width-ratio": { type: "string" },
      "padding-ratio": { type: "string" },
      skip: { type: "string", short: "s" },
      quality: { type: "string", short: "q" },
    },
  });

  if (!values.input || !values.logo) {
    console.error("Error: --input and --logo are required");
    process.exit(1);
  }

  const inputDir = resolve(values.input);
  const logoPath = resolve(values.logo);

  if (!existsSync(inputDir)) {
    console.error(`Input directory not found: ${inputDir}`);
    process.exit(1);
  }
  if (!existsSync(logoPath)) {
    console.error(`Logo file not found: ${logoPath}`);
    process.exit(1);
  }

  const skipFiles = new Set(
    (values.skip ?? "cover.png").split(",").map((s) => s.trim()),
  );

  return {
    inputDir,
    outputDir: resolve(values.output ?? join(inputDir, "..", "watermarked")),
    logoPath,
    opacity: parseFloat(values.opacity ?? "0.35"),
    position: (values.position ?? "bottom-left") as "bottom-left" | "bottom-right",
    logoWidthRatio: parseFloat(values["logo-width-ratio"] ?? "0.03"),
    paddingRatio: parseFloat(values["padding-ratio"] ?? "0.012"),
    skipFiles,
    quality: parseInt(values.quality ?? "95", 10),
  };
}

async function watermarkImage(
  inputPath: string,
  outputPath: string,
  config: ReturnType<typeof parseCliArgs>,
): Promise<void> {
  const metadata = await sharp(inputPath).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error("Could not read image dimensions");
  }

  // Scale logo size based on image dimensions
  const logoWidth = Math.round(metadata.width * config.logoWidthRatio);
  const padding = Math.round(metadata.width * config.paddingRatio);

  // Prepare the logo: resize, make white, apply opacity
  const resizedLogo = await sharp(config.logoPath)
    .resize(logoWidth)
    .ensureAlpha()
    .toBuffer();

  // Get logo dimensions after resize
  const logoMeta = await sharp(resizedLogo).metadata();
  const logoHeight = logoMeta.height ?? logoWidth;

  // Apply opacity to logo while keeping original colors
  const opaquelogo = await sharp(resizedLogo)
    .ensureAlpha()
    .composite([
      {
        input: Buffer.from([
          0, 0, 0, Math.round(255 * config.opacity),
        ]),
        raw: { width: 1, height: 1, channels: 4 },
        tile: true,
        blend: "dest-in",
      },
    ])
    .toBuffer();

  // Calculate position
  let left: number;
  let top: number;

  if (config.position === "bottom-right") {
    left = metadata.width - logoWidth - padding;
    top = metadata.height - logoHeight - padding;
  } else {
    // bottom-left (default)
    left = padding;
    top = metadata.height - logoHeight - padding;
  }

  // Composite with screen-like blend (sharp uses 'screen' blend)
  const ext = extname(outputPath).toLowerCase();
  const composited = sharp(inputPath).composite([
    {
      input: opaquelogo,
      left: Math.max(0, left),
      top: Math.max(0, top),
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

  const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);
  const imageFiles = readdirSync(config.inputDir)
    .filter((f) => imageExtensions.has(extname(f).toLowerCase()))
    .sort();

  if (imageFiles.length === 0) {
    console.error(`No image files found in ${config.inputDir}`);
    process.exit(1);
  }

  console.log(`Watermarking ${imageFiles.length} images`);
  console.log(`Logo: ${config.logoPath}`);
  console.log(`Opacity: ${config.opacity}, Position: ${config.position}`);
  console.log(`Skipping: ${[...config.skipFiles].join(", ")}`);
  console.log(`Output: ${config.outputDir}\n`);

  for (const file of imageFiles) {
    const inputPath = join(config.inputDir, file);
    const outputPath = join(config.outputDir, file);

    if (config.skipFiles.has(file)) {
      // Copy without watermark
      console.log(`  ${file}: skipping (copying without watermark)`);
      copyFileSync(inputPath, outputPath);
      continue;
    }

    try {
      console.log(`  ${file}: watermarking...`);
      await watermarkImage(inputPath, outputPath, config);
      console.log(`    Saved: ${basename(outputPath)}`);
    } catch (err: any) {
      console.error(`    ERROR: ${err.message ?? err}`);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
