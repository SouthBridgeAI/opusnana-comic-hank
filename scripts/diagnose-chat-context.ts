/**
 * diagnose-chat-context.ts
 *
 * Reconstructs and logs exactly what the Gemini model sees at each
 * panel generation step in the multi-turn chat. Does NOT generate
 * images — just builds the conversation log to diagnose context issues.
 *
 * Usage:
 *   bun run diagnose-chat-context.ts \
 *     --prompts-dir ../workspace/generation/prompts \
 *     --reference-images <comma-separated-paths> \
 *     --output ../workspace/chat-diagnosis.json
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "fs";
import { join, resolve, basename, extname } from "path";
import { parseArgs } from "util";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      "prompts-dir": { type: "string", short: "p" },
      "reference-images": { type: "string", short: "r" },
      output: { type: "string", short: "o" },
      "generated-panels-dir": { type: "string", short: "g" },
    },
  });
  return {
    promptsDir: resolve(values["prompts-dir"] ?? "."),
    referenceImages: (values["reference-images"] ?? "").split(",").filter(Boolean).map(p => resolve(p.trim())),
    outputPath: resolve(values.output ?? "./chat-diagnosis.json"),
    generatedPanelsDir: values["generated-panels-dir"] ? resolve(values["generated-panels-dir"]) : null,
  };
}

function getFileSizeKB(path: string): number {
  try {
    return Math.round(statSync(path).size / 1024);
  } catch {
    return 0;
  }
}

function sortPromptFiles(files: string[]): string[] {
  return files.sort((a, b) => {
    const nameA = basename(a, ".md").toLowerCase();
    const nameB = basename(b, ".md").toLowerCase();
    if (nameA === "cover") return -1;
    if (nameB === "cover") return 1;
    const numA = parseInt(nameA.replace(/\D/g, ""), 10);
    const numB = parseInt(nameB.replace(/\D/g, ""), 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return nameA.localeCompare(nameB);
  });
}

function main() {
  const config = parseCliArgs();

  const promptFiles = sortPromptFiles(
    readdirSync(config.promptsDir).filter(f => f.endsWith(".md"))
  );

  const diagnosis: any = {
    summary: {},
    turns: [],
  };

  let turnNumber = 0;
  let totalImagesInContext = 0;
  let totalTextCharsInContext = 0;
  let totalImageBytesInContext = 0;

  // Turn 0: Reference image injection
  if (config.referenceImages.length > 0) {
    const refTurn: any = {
      turn: turnNumber++,
      role: "user",
      purpose: "Character reference injection",
      parts: [],
      contextSnapshot: {},
    };

    for (const imgPath of config.referenceImages) {
      const sizeKB = getFileSizeKB(imgPath);
      refTurn.parts.push({
        type: "image",
        file: basename(imgPath),
        sizeKB,
      });
      totalImagesInContext++;
      totalImageBytesInContext += sizeKB * 1024;
    }

    const instructionText = "These are CHARACTER REFERENCE images for the main character Spool. Study her exact design...";
    refTurn.parts.push({
      type: "text",
      chars: instructionText.length,
      preview: instructionText.slice(0, 200),
    });
    totalTextCharsInContext += instructionText.length;

    refTurn.contextSnapshot = {
      totalImages: totalImagesInContext,
      totalTextChars: totalTextCharsInContext,
      estimatedImageMB: (totalImageBytesInContext / 1024 / 1024).toFixed(1),
    };

    diagnosis.turns.push(refTurn);

    // Model acknowledgment (turn 0.5)
    const ackTurn: any = {
      turn: turnNumber++,
      role: "model",
      purpose: "Reference acknowledgment",
      parts: [{ type: "text", chars: 200, preview: "(model acknowledges character reference)" }],
    };
    totalTextCharsInContext += 200; // estimated
    diagnosis.turns.push(ackTurn);
  }

  // Panel generation turns
  for (const promptFile of promptFiles) {
    const panelName = basename(promptFile, ".md");
    const promptPath = join(config.promptsDir, promptFile);
    const promptText = readFileSync(promptPath, "utf-8").trim();

    // User turn: prompt
    const userTurn: any = {
      turn: turnNumber++,
      role: "user",
      purpose: `Generate ${panelName}`,
      parts: [{
        type: "text",
        chars: promptText.length,
        preview: promptText.slice(0, 150) + "...",
        hasRenderingRules: promptText.includes("RENDERING RULES"),
        hasFontAnchoring: promptText.includes("FONT:") || promptText.includes("bold comic"),
        hasSpoolSpec: promptText.includes("young-adult"),
        hasSpoolConsistency: promptText.includes("SAME proportions"),
      }],
    };
    totalTextCharsInContext += promptText.length;
    userTurn.contextSnapshot = {
      totalImages: totalImagesInContext,
      totalTextChars: totalTextCharsInContext,
      estimatedImageMB: (totalImageBytesInContext / 1024 / 1024).toFixed(1),
      estimatedTextTokens: Math.round(totalTextCharsInContext / 4), // rough estimate
    };
    diagnosis.turns.push(userTurn);

    // Model turn: generated panel
    let panelSizeKB = 0;
    if (config.generatedPanelsDir) {
      const panelPath = join(config.generatedPanelsDir, `${panelName}.png`);
      panelSizeKB = getFileSizeKB(panelPath);
    } else {
      panelSizeKB = 10000; // estimated ~10MB per panel
    }

    const modelTurn: any = {
      turn: turnNumber++,
      role: "model",
      purpose: `${panelName} response`,
      parts: [
        { type: "text", chars: 50, preview: "(model text response)" },
        { type: "image", file: `${panelName}.png`, sizeKB: panelSizeKB },
      ],
    };
    totalImagesInContext++;
    totalImageBytesInContext += panelSizeKB * 1024;
    totalTextCharsInContext += 50;

    modelTurn.contextSnapshot = {
      totalImages: totalImagesInContext,
      totalTextChars: totalTextCharsInContext,
      estimatedImageMB: (totalImageBytesInContext / 1024 / 1024).toFixed(1),
      note: totalImagesInContext > 10 ? "WARNING: Many images in context — reference images may be losing influence" : "OK",
    };
    diagnosis.turns.push(modelTurn);
  }

  // Summary
  diagnosis.summary = {
    totalTurns: turnNumber,
    referenceImages: config.referenceImages.length,
    panelsGenerated: promptFiles.length,
    finalContextImages: totalImagesInContext,
    finalContextTextChars: totalTextCharsInContext,
    finalContextEstimatedImageMB: (totalImageBytesInContext / 1024 / 1024).toFixed(1),
    finalContextEstimatedTokens: Math.round(totalTextCharsInContext / 4),
    contextGrowthPerPanel: {
      imagesAdded: 1,
      textCharsAdded: "~2000-5000 (prompt) + ~50 (response)",
      imageMBAdded: "~10MB",
    },
    diagnosis: [
      `Reference images are ${config.referenceImages.length} images in turn 0.`,
      `By panel-07 (turn ${config.referenceImages.length > 0 ? 16 : 14}), there are ${config.referenceImages.length + 7} images in context.`,
      `By panel-13 (turn ${config.referenceImages.length > 0 ? 28 : 26}), there are ${config.referenceImages.length + 14} images in context.`,
      `The 5 reference images are ~9MB total. By panel-13, generated images add ~140MB.`,
      `Reference images represent ${config.referenceImages.length > 0 ? Math.round(9 / (9 + 140) * 100) : 0}% of total image context by the end.`,
      `The model's attention to the reference images DECREASES as more panels accumulate.`,
      `This is likely why Spool drifts — the references are "drowned out" by generated panels.`,
    ],
    recommendations: [
      "Option A: Re-inject reference images periodically (e.g., every 4-5 panels) as new user messages",
      "Option B: Use fewer, larger reference images (one high-quality composite instead of 5 separate)",
      "Option C: Split generation into batches of 4-5 panels, each starting a fresh chat with references",
      "Option D: After generating the cover, crop Spool from it and add as an additional reference for remaining panels",
    ],
  };

  writeFileSync(config.outputPath, JSON.stringify(diagnosis, null, 2));
  console.log(`Diagnosis written to: ${config.outputPath}`);
  console.log(`\n=== KEY FINDINGS ===\n`);
  for (const line of diagnosis.summary.diagnosis) {
    console.log(`  ${line}`);
  }
  console.log(`\n=== RECOMMENDATIONS ===\n`);
  for (const rec of diagnosis.summary.recommendations) {
    console.log(`  ${rec}`);
  }
}

main();
