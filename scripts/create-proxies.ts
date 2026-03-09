/**
 * create-proxies.ts
 *
 * Creates compressed proxy images for files that exceed a size OR dimension limit.
 * Designed to work around API image constraints (e.g., Anthropic's many-image
 * 2000px edge cap) while preserving full-resolution originals for final output.
 * while preserving full-resolution originals for final output.
 *
 * Strategy: JPEG conversion first, but ALWAYS fit inside max-width if the
 * original image exceeds the allowed largest edge.
 *
 * Usage:
 *   bun run create-proxies.ts --input <dir> [options]
 *
 * Options:
 *   --input, -i       Input directory containing images (required)
 *   --max-mb          Max file size in MB (default: env IMAGE_PROXY_MAX_MB or 4)
 *   --quality         JPEG quality 1-100 (default: 90)
 *   --max-width       Max longest edge if resize needed (default: 2000)
 *   --recursive       Also process subdirectories
 *   --output-dir      Custom output directory (default: <input>/_proxy)
 *   --dry-run         Show what would be done without creating files
 *
 * Environment:
 *   IMAGE_PROXY_MAX_MB  Default size limit (overridden by --max-mb flag)
 */

import sharp from "sharp";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  symlinkSync,
  copyFileSync,
} from "fs";
import { join, resolve, extname, basename, relative } from "path";
import { parseArgs } from "util";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".tiff"]);

interface ProxyConfig {
  inputDir: string;
  outputDir: string;
  maxBytes: number;
  quality: number;
  maxWidth: number;
  recursive: boolean;
  dryRun: boolean;
}

interface ProxyResult {
  file: string;
  originalSize: number;
  proxySize: number;
  action: "proxied" | "copied" | "skipped" | "error";
  details?: string;
}

function parseCliArgs(): ProxyConfig {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      "max-mb": { type: "string" },
      quality: { type: "string", short: "q" },
      "max-width": { type: "string", short: "w" },
      recursive: { type: "boolean", short: "r", default: false },
      "output-dir": { type: "string", short: "o" },
      "dry-run": { type: "boolean", default: false },
    },
  });

  if (!values.input) {
    console.error("Error: --input directory is required");
    console.error(
      "Usage: bun run create-proxies.ts --input <dir> [--max-mb 4] [--quality 90]",
    );
    process.exit(1);
  }

  const inputDir = resolve(values.input);
  if (!existsSync(inputDir)) {
    console.error(`Input directory not found: ${inputDir}`);
    process.exit(1);
  }

  const envVal = process.env.IMAGE_PROXY_MAX_MB ?? "4";
  const cliVal = values["max-mb"] ?? envVal;
  const isUnlimited = String(cliVal).toLowerCase() === "unlimited";
  const maxMb = isUnlimited ? Infinity : parseFloat(String(cliVal));

  if (!isUnlimited && maxMb <= 0) {
    console.log("Proxy creation disabled (max-mb <= 0)");
    process.exit(0);
  }

  return {
    inputDir,
    outputDir: values["output-dir"]
      ? resolve(values["output-dir"])
      : join(inputDir, "_proxy"),
    maxBytes: maxMb * 1024 * 1024,
    quality: parseInt(values.quality ?? "90", 10),
    maxWidth: parseInt(values["max-width"] ?? "2000", 10),
    recursive: values.recursive ?? false,
    dryRun: values["dry-run"] ?? false,
  };
}

function findImages(dir: string, recursive: boolean): string[] {
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // Skip _proxy directories
    if (entry.name === "_proxy") continue;

    const fullPath = join(dir, entry.name);

    if (entry.isDirectory() && recursive) {
      results.push(...findImages(fullPath, true));
    } else if (entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

async function createProxy(
  inputPath: string,
  outputPath: string,
  config: ProxyConfig,
): Promise<ProxyResult> {
  const fileName = basename(inputPath);
  const originalSize = statSync(inputPath).size;
  const metadata = await sharp(inputPath).metadata();
  const originalWidth = metadata.width ?? 0;
  const originalHeight = metadata.height ?? 0;
  const largestEdge = Math.max(originalWidth, originalHeight);
  const needsResize = largestEdge > config.maxWidth;

  // Already under both limits — just copy as-is.
  if (originalSize <= config.maxBytes && !needsResize) {
    if (!config.dryRun) {
      copyFileSync(inputPath, outputPath);
    }
    return {
      file: fileName,
      originalSize,
      proxySize: originalSize,
      action: "copied",
      details: "already under size + dimension limits",
    };
  }

  // Need to compress or downscale. Strategy:
  // 1. Fit inside maxWidth if needed, then JPEG encode
  // 2. If still too big, progressively reduce dimensions

  const proxyJpgPath = outputPath.replace(/\.[^.]+$/, ".jpg");

  try {
    // Step 1: Enforce dimension limit up front.
    let pipeline = sharp(inputPath);
    if (needsResize) {
      pipeline = pipeline.resize(config.maxWidth, config.maxWidth, {
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    let buffer = await pipeline.jpeg({ quality: config.quality }).toBuffer();

    // Step 2: If still over limit, reduce dimensions further.
    if (buffer.length > config.maxBytes) {
      const startingEdge = needsResize ? config.maxWidth : (largestEdge || 2528);
      const widths = [
        Math.round(startingEdge * 0.9),
        Math.round(startingEdge * 0.8),
        Math.round(startingEdge * 0.6),
        1600,
        1280,
        1024,
        800,
      ].filter((width, index, all) => width > 0 && width < startingEdge && all.indexOf(width) === index);

      for (const width of widths) {
        buffer = await sharp(inputPath)
          .resize(width, width, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: config.quality })
          .toBuffer();

        if (buffer.length <= config.maxBytes) {
          break;
        }
      }

      // Step 3: Nuclear option — reduce quality too
      if (buffer.length > config.maxBytes) {
        for (const q of [80, 70, 60]) {
          buffer = await sharp(inputPath)
            .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: q })
            .toBuffer();

          if (buffer.length <= config.maxBytes) {
            break;
          }
        }
      }
    }

    if (!config.dryRun) {
      const { writeFileSync } = await import("fs");
      writeFileSync(proxyJpgPath, buffer);
    }

    const finalMetadata = await sharp(buffer).metadata();
    const finalWidth = finalMetadata.width ?? 0;
    const finalHeight = finalMetadata.height ?? 0;

    return {
      file: fileName,
      originalSize,
      proxySize: buffer.length,
      action: "proxied",
      details: `${originalWidth}x${originalHeight} → ${finalWidth}x${finalHeight}; ${(originalSize / 1024 / 1024).toFixed(1)}MB → ${(buffer.length / 1024 / 1024).toFixed(1)}MB`,
    };
  } catch (err: any) {
    return {
      file: fileName,
      originalSize,
      proxySize: 0,
      action: "error",
      details: err.message?.slice(0, 100),
    };
  }
}

async function processDirectory(
  dir: string,
  config: ProxyConfig,
): Promise<ProxyResult[]> {
  const images = findImages(dir, false); // Find images in this specific dir
  if (images.length === 0) return [];

  // Determine output dir — either custom or _proxy sibling
  const outDir = config.outputDir === join(config.inputDir, "_proxy")
    ? join(dir, "_proxy")
    : config.outputDir;

  if (!config.dryRun) {
    mkdirSync(outDir, { recursive: true });
  }

  const results: ProxyResult[] = [];

  for (const imgPath of images) {
    const outPath = join(outDir, basename(imgPath));
    const result = await createProxy(imgPath, outPath, config);
    results.push(result);
  }

  return results;
}

async function main() {
  const config = parseCliArgs();

  console.log(`\n=== Create Proxies ===`);
  console.log(`  Input:     ${config.inputDir}`);
  console.log(`  Output:    ${config.outputDir}`);
  console.log(`  Max size:  ${config.maxBytes === Infinity ? "unlimited (copy only)" : `${(config.maxBytes / 1024 / 1024).toFixed(1)} MB`}`);
  console.log(`  Quality:   ${config.quality}`);
  console.log(`  Max edge:  ${config.maxWidth}px`);
  console.log(`  Recursive: ${config.recursive}`);
  if (config.dryRun) console.log(`  DRY RUN — no files will be created`);
  console.log();

  let allResults: ProxyResult[] = [];

  if (config.recursive) {
    // Process each subdirectory that contains images
    const dirs = [config.inputDir];
    const stack = [config.inputDir];

    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name !== "_proxy" && entry.name !== "node_modules") {
          const subDir = join(current, entry.name);
          dirs.push(subDir);
          stack.push(subDir);
        }
      }
    }

    for (const dir of dirs) {
      const results = await processDirectory(dir, config);
      if (results.length > 0) {
        const relDir = relative(config.inputDir, dir) || ".";
        console.log(`  ${relDir}/`);
        for (const r of results) {
          const icon = r.action === "proxied" ? "→" : r.action === "copied" ? "=" : "✗";
          console.log(`    ${icon} ${r.file} ${r.details ?? ""}`);
        }
        allResults.push(...results);
      }
    }
  } else {
    allResults = await processDirectory(config.inputDir, config);
    for (const r of allResults) {
      const icon = r.action === "proxied" ? "→" : r.action === "copied" ? "=" : "✗";
      console.log(`  ${icon} ${r.file} ${r.details ?? ""}`);
    }
  }

  // Summary
  const proxied = allResults.filter((r) => r.action === "proxied");
  const copied = allResults.filter((r) => r.action === "copied");
  const errors = allResults.filter((r) => r.action === "error");

  console.log(`\n=== Summary ===`);
  console.log(`  Total images:  ${allResults.length}`);
  console.log(`  Proxied:       ${proxied.length}${config.maxBytes === Infinity ? "" : ` (compressed to fit under ${(config.maxBytes / 1024 / 1024).toFixed(0)}MB)`}`);
  console.log(`  Already safe:  ${copied.length} (copied as-is)`);
  if (errors.length > 0) {
    console.log(`  Errors:        ${errors.length}`);
    for (const e of errors) {
      console.error(`    ${e.file}: ${e.details}`);
    }
  }

  if (proxied.length > 0) {
    const totalOriginal = proxied.reduce((s, r) => s + r.originalSize, 0);
    const totalProxy = proxied.reduce((s, r) => s + r.proxySize, 0);
    console.log(
      `  Compression:   ${(totalOriginal / 1024 / 1024).toFixed(1)}MB → ${(totalProxy / 1024 / 1024).toFixed(1)}MB (${((1 - totalProxy / totalOriginal) * 100).toFixed(0)}% reduction)`,
    );
  }

  if (errors.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
