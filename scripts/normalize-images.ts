/**
 * normalize-images.ts
 *
 * Port of normalize_v2.py — Smart image normalization.
 * - Detects brightness issues and applies gamma correction
 * - Applies auto-levels to stretch histogram to full 0-255 range
 * - Targets balanced mean luminance around 145
 *
 * Usage:
 *   bun run normalize-images.ts \
 *     --input ./raw-panels \
 *     --output ./normalized \
 *     [--target-luminance 145] \
 *     [--black-point 1.0] \
 *     [--white-point 0.5] \
 *     [--quality 95]
 */

import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, extname } from "path";
import { parseArgs } from "util";

// --- Config ---

interface NormalizeConfig {
  inputDir: string;
  outputDir: string;
  targetMeanLuminance: number;
  blackPointPercentile: number;
  whitePointPercentile: number;
  minGamma: number;
  maxGamma: number;
  quality: number;
}

function parseCliArgs(): NormalizeConfig {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      "target-luminance": { type: "string" },
      "black-point": { type: "string" },
      "white-point": { type: "string" },
      quality: { type: "string", short: "q" },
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
    outputDir: resolve(values.output ?? join(inputDir, "..", "normalized")),
    targetMeanLuminance: parseFloat(values["target-luminance"] ?? "145"),
    blackPointPercentile: parseFloat(values["black-point"] ?? "1.0"),
    whitePointPercentile: parseFloat(values["white-point"] ?? "0.5"),
    minGamma: 0.8,
    maxGamma: 1.6,
    quality: parseInt(values.quality ?? "95", 10),
  };
}

// --- Image Processing ---

function getLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function calculateGammaForTarget(currentMean: number, targetMean: number, min: number, max: number): number {
  if (currentMean <= 0) return 1.0;
  const gamma = Math.log(targetMean / 255) / Math.log(currentMean / 255);
  return Math.min(max, Math.max(min, gamma));
}

function percentile(sortedArr: Float64Array, pct: number): number {
  const index = (pct / 100) * (sortedArr.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedArr[lower];
  const frac = index - lower;
  return sortedArr[lower] * (1 - frac) + sortedArr[upper] * frac;
}

async function normalizeImage(
  inputPath: string,
  outputPath: string,
  config: NormalizeConfig,
): Promise<void> {
  const image = sharp(inputPath).removeAlpha();
  const { data, info } = await image
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const pixels = width * height;
  const rawData = new Uint8Array(data);

  // Calculate current mean luminance
  let luminanceSum = 0;
  for (let i = 0; i < pixels; i++) {
    const offset = i * channels;
    luminanceSum += getLuminance(rawData[offset], rawData[offset + 1], rawData[offset + 2]);
  }
  const currentMean = luminanceSum / pixels;

  // Count dark/bright pixels
  let darkCount = 0;
  let brightCount = 0;
  for (let i = 0; i < pixels; i++) {
    const offset = i * channels;
    const lum = getLuminance(rawData[offset], rawData[offset + 1], rawData[offset + 2]);
    if (lum < 51) darkCount++;
    if (lum > 204) brightCount++;
  }

  const darkPct = (darkCount / pixels) * 100;
  const brightPct = (brightCount / pixels) * 100;

  console.log(`  Before: mean=${currentMean.toFixed(0)}, dark=${darkPct.toFixed(1)}%, bright=${brightPct.toFixed(1)}%`);

  // Step 1: Gamma correction if needed
  const processedData = new Float64Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    processedData[i] = rawData[i];
  }

  if (Math.abs(currentMean - config.targetMeanLuminance) > 10) {
    const gamma = calculateGammaForTarget(
      currentMean,
      config.targetMeanLuminance,
      config.minGamma,
      config.maxGamma,
    );
    const direction = currentMean > config.targetMeanLuminance ? "too bright" : "too dark";
    console.log(`  Applying gamma=${gamma.toFixed(2)} (image is ${direction})`);

    for (let i = 0; i < processedData.length; i++) {
      processedData[i] = Math.pow(processedData[i] / 255, gamma) * 255;
    }
  } else {
    console.log(`  Brightness OK, skipping gamma`);
  }

  // Step 2: Auto-levels (per channel)
  for (let c = 0; c < 3; c++) {
    // Extract channel values
    const channelValues = new Float64Array(pixels);
    for (let i = 0; i < pixels; i++) {
      channelValues[i] = processedData[i * channels + c];
    }

    // Sort for percentile calculation
    const sorted = new Float64Array(channelValues).sort();
    const blackPoint = percentile(sorted, config.blackPointPercentile);
    const whitePoint = percentile(sorted, 100 - config.whitePointPercentile);

    const range = Math.max(whitePoint - blackPoint, 1);

    // Stretch histogram
    for (let i = 0; i < pixels; i++) {
      const idx = i * channels + c;
      const stretched = ((processedData[idx] - blackPoint) * 255) / range;
      processedData[idx] = Math.min(255, Math.max(0, stretched));
    }
  }

  // Convert back to uint8
  const outputData = Buffer.alloc(rawData.length);
  for (let i = 0; i < processedData.length; i++) {
    outputData[i] = Math.round(Math.min(255, Math.max(0, processedData[i])));
  }

  // Calculate new mean luminance
  let newLuminanceSum = 0;
  for (let i = 0; i < pixels; i++) {
    const offset = i * channels;
    newLuminanceSum += getLuminance(outputData[offset], outputData[offset + 1], outputData[offset + 2]);
  }
  const newMean = newLuminanceSum / pixels;

  // Count new dark/bright
  let newDark = 0;
  let newBright = 0;
  for (let i = 0; i < pixels; i++) {
    const offset = i * channels;
    const lum = getLuminance(outputData[offset], outputData[offset + 1], outputData[offset + 2]);
    if (lum < 51) newDark++;
    if (lum > 204) newBright++;
  }

  console.log(`  After:  mean=${newMean.toFixed(0)}, dark=${((newDark / pixels) * 100).toFixed(1)}%, bright=${((newBright / pixels) * 100).toFixed(1)}%`);

  // Save
  const ext = extname(outputPath).toLowerCase();
  const outputImage = sharp(outputData, { raw: { width, height, channels: 3 } });

  if (ext === ".jpg" || ext === ".jpeg") {
    await outputImage.jpeg({ quality: config.quality }).toFile(outputPath);
  } else {
    await outputImage.png().toFile(outputPath);
  }
}

// --- Main ---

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

  console.log(`Found ${imageFiles.length} images`);
  console.log(`Target mean luminance: ${config.targetMeanLuminance}`);
  console.log(`Output: ${config.outputDir}\n`);

  for (const file of imageFiles) {
    console.log(`\nProcessing: ${file}`);
    const inputPath = join(config.inputDir, file);
    const outputPath = join(config.outputDir, file);

    try {
      await normalizeImage(inputPath, outputPath, config);
      console.log(`  Saved: ${outputPath}`);
    } catch (err: any) {
      console.error(`  ERROR: ${err.message ?? err}`);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
