/**
 * post-process-pipeline.ts
 *
 * Single script that runs the entire post-processing pipeline:
 *   approved/ → normalize → border → resize → watermark → final/
 *
 * Usage:
 *   bun run post-process-pipeline.ts \
 *     --input ./workspace/approved \
 *     --output ./workspace/post-processed \
 *     [--logo ./read_only_data_source/assets/logo.png] \
 *     [--width 1200] [--height 896]
 */

import { existsSync, mkdirSync, cpSync, readdirSync } from "fs";
import { resolve, join } from "path";
import { parseArgs } from "util";
import { execSync } from "child_process";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      logo: { type: "string", short: "l" },
      width: { type: "string", short: "w" },
      height: { type: "string", short: "h" },
      "scripts-dir": { type: "string" },
    },
  });

  return {
    inputDir: resolve(values.input ?? "./workspace/approved"),
    outputDir: resolve(values.output ?? "./workspace/post-processed"),
    logoPath: values.logo ? resolve(values.logo) : null,
    width: parseInt(values.width ?? "1200", 10),
    height: parseInt(values.height ?? "896", 10),
    scriptsDir: resolve(values["scripts-dir"] ?? "."),
  };
}

function run(cmd: string, cwd: string) {
  console.log(`  $ ${cmd}`);
  try {
    execSync(cmd, { cwd, stdio: "inherit", timeout: 120000 });
  } catch (err: any) {
    console.error(`  FAILED: ${err.message?.slice(0, 200)}`);
    throw err;
  }
}

async function main() {
  const config = parseCliArgs();

  if (!existsSync(config.inputDir)) {
    console.error(`Input directory not found: ${config.inputDir}`);
    process.exit(1);
  }

  const panels = readdirSync(config.inputDir).filter(f => f.endsWith(".png"));
  if (panels.length === 0) {
    console.error(`No PNG files in ${config.inputDir}`);
    process.exit(1);
  }

  // Create all stage directories
  const stages = ["normalized", "bordered", "resized", "watermarked", "final"];
  for (const stage of stages) {
    mkdirSync(join(config.outputDir, stage), { recursive: true });
  }

  console.log(`\n=== Post-Processing Pipeline ===`);
  console.log(`Input: ${panels.length} panels from ${config.inputDir}`);
  console.log(`Logo: ${config.logoPath ?? "none"}`);
  console.log(`Target: ${config.width}x${config.height}\n`);

  const sd = config.scriptsDir;

  // Step 1: Normalize colors
  console.log("\n[1/5] Normalizing colors...");
  run(`bun run normalize-images.ts --input "${config.inputDir}" --output "${join(config.outputDir, "normalized")}"`, sd);

  // Step 2: Normalize borders
  console.log("\n[2/5] Normalizing borders...");
  run(`bun run normalize-borders.ts --input "${join(config.outputDir, "normalized")}" --output "${join(config.outputDir, "bordered")}" --skip "cover.png"`, sd);

  // Step 3: Resize
  console.log("\n[3/5] Resizing...");
  run(`bun run resize-images.ts --input "${join(config.outputDir, "bordered")}" --output "${join(config.outputDir, "resized")}" --width ${config.width} --height ${config.height}`, sd);

  // Step 4: Watermark (if logo exists)
  if (config.logoPath && existsSync(config.logoPath)) {
    console.log("\n[4/5] Watermarking...");
    run(`bun run watermark-images.ts --input "${join(config.outputDir, "resized")}" --output "${join(config.outputDir, "watermarked")}" --logo "${config.logoPath}" --skip "cover.png"`, sd);
  } else {
    console.log("\n[4/5] No logo — copying resized to watermarked...");
    cpSync(join(config.outputDir, "resized"), join(config.outputDir, "watermarked"), { recursive: true });
  }

  // Step 5: Copy to final
  console.log("\n[5/5] Creating final output...");
  cpSync(join(config.outputDir, "watermarked"), join(config.outputDir, "final"), { recursive: true });

  const finalPanels = readdirSync(join(config.outputDir, "final")).filter(f => f.endsWith(".png"));
  console.log(`\n=== Pipeline complete: ${finalPanels.length} panels processed ===`);
}

main().catch(err => {
  console.error("Pipeline failed:", err.message ?? err);
  process.exit(1);
});
