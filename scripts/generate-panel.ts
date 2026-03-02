/**
 * generate-panel.ts
 *
 * Generates a single comic panel image using the Gemini API (Nano Banana).
 *
 * Usage:
 *   bun run generate-panel.ts \
 *     --prompt "A cute frog wearing a hard hat standing on a lily pad" \
 *     --output ./panels/panel-01.png \
 *     [--model gemini-2.5-flash-preview-image] \
 *     [--size 2K] \
 *     [--aspect-ratio 3:2] \
 *     [--reference-images ./refs/style1.png,./refs/style2.png] \
 *     [--prompt-file ./prompts/panel-01.md] \
 *     [--system-prompt "You are a comic artist..."] \
 *     [--system-prompt-file ./prompts/system.md]
 *
 * Environment:
 *   GOOGLE_API_KEY or GEMINI_API_KEY must be set.
 *
 * If --prompt-file is provided, its content is used as the prompt (--prompt is ignored).
 * Reference images are sent as inline base64 data alongside the prompt.
 */

import { GoogleGenAI, type GenerateContentConfig } from "@google/genai";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { dirname, resolve, extname } from "path";
import { parseArgs } from "util";

// --- Types ---

interface PanelConfig {
  prompt: string;
  systemPrompt?: string;
  outputPath: string;
  model: string;
  imageSize: string;
  aspectRatio: string;
  referenceImages: string[];
}

// --- Argument Parsing ---

function parseCliArgs(): PanelConfig {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      prompt: { type: "string", short: "p" },
      "prompt-file": { type: "string" },
      "system-prompt": { type: "string" },
      "system-prompt-file": { type: "string" },
      output: { type: "string", short: "o" },
      model: { type: "string", short: "m" },
      size: { type: "string", short: "s" },
      "aspect-ratio": { type: "string", short: "a" },
      "reference-images": { type: "string", short: "r" },
    },
  });

  // Resolve prompt
  let prompt = values.prompt ?? "";
  if (values["prompt-file"]) {
    const promptFilePath = resolve(values["prompt-file"]);
    if (!existsSync(promptFilePath)) {
      console.error(`Prompt file not found: ${promptFilePath}`);
      process.exit(1);
    }
    prompt = readFileSync(promptFilePath, "utf-8").trim();
  }

  if (!prompt) {
    console.error("Error: --prompt or --prompt-file is required");
    process.exit(1);
  }

  // Resolve system prompt
  let systemPrompt: string | undefined;
  if (values["system-prompt-file"]) {
    const spPath = resolve(values["system-prompt-file"]);
    if (!existsSync(spPath)) {
      console.error(`System prompt file not found: ${spPath}`);
      process.exit(1);
    }
    systemPrompt = readFileSync(spPath, "utf-8").trim();
  } else if (values["system-prompt"]) {
    systemPrompt = values["system-prompt"];
  }

  // Resolve output
  const outputPath = values.output ? resolve(values.output) : resolve("./output.png");

  // Resolve reference images
  const referenceImages: string[] = [];
  if (values["reference-images"]) {
    for (const imgPath of values["reference-images"].split(",")) {
      const resolved = resolve(imgPath.trim());
      if (!existsSync(resolved)) {
        console.error(`Reference image not found: ${resolved}`);
        process.exit(1);
      }
      referenceImages.push(resolved);
    }
  }

  return {
    prompt,
    systemPrompt,
    outputPath,
    model: values.model ?? "gemini-3.1-flash-image-preview",
    imageSize: values.size ?? "2K",
    aspectRatio: values["aspect-ratio"] ?? "3:2",
    referenceImages,
  };
}

// --- Image Helpers ---

function getMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    default:
      return "image/png";
  }
}

function loadImageAsBase64(filePath: string): { data: string; mimeType: string } {
  const buffer = readFileSync(filePath);
  return {
    data: buffer.toString("base64"),
    mimeType: getMimeType(filePath),
  };
}

// --- Main ---

async function generatePanel(config: PanelConfig): Promise<void> {
  const apiKey = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GOOGLE_API_KEY or GEMINI_API_KEY environment variable must be set");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey });

  // Build content parts
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  // Add reference images first (so model sees them before the prompt)
  for (const imgPath of config.referenceImages) {
    const img = loadImageAsBase64(imgPath);
    parts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: img.data,
      },
    });
    console.log(`  Reference image: ${imgPath} (${img.mimeType})`);
  }

  // Add the text prompt
  parts.push({ text: config.prompt });

  console.log(`\nGenerating panel...`);
  console.log(`  Model: ${config.model}`);
  console.log(`  Size: ${config.imageSize}`);
  console.log(`  Aspect Ratio: ${config.aspectRatio}`);
  console.log(`  Prompt: ${config.prompt.slice(0, 120)}${config.prompt.length > 120 ? "..." : ""}`);
  console.log(`  Reference images: ${config.referenceImages.length}`);

  const genConfig: GenerateContentConfig = {
    responseModalities: ["TEXT", "IMAGE"],
    imageConfig: {
      aspectRatio: config.aspectRatio as any,
      imageSize: config.imageSize as any,
    },
  };

  if (config.systemPrompt) {
    genConfig.systemInstruction = config.systemPrompt;
  }

  const response = await client.models.generateContent({
    model: config.model,
    contents: [{ role: "user", parts }],
    config: genConfig,
  });

  // Extract image from response
  const candidates = response.candidates;
  if (!candidates || candidates.length === 0) {
    console.error("Error: No candidates in response");
    console.error("Response:", JSON.stringify(response, null, 2).slice(0, 500));
    process.exit(1);
  }

  const responseParts = candidates[0].content?.parts;
  if (!responseParts) {
    console.error("Error: No parts in response candidate");
    process.exit(1);
  }

  let imageFound = false;
  let textResponse = "";

  for (const part of responseParts) {
    if (part.text) {
      textResponse += part.text;
    }
    if (part.inlineData?.data) {
      // Save the image
      const outputDir = dirname(config.outputPath);
      if (!existsSync(outputDir)) {
        mkdirSync(outputDir, { recursive: true });
      }

      const imageBuffer = Buffer.from(part.inlineData.data, "base64");
      writeFileSync(config.outputPath, imageBuffer);
      console.log(`\n  Image saved to: ${config.outputPath}`);
      console.log(`  Size: ${(imageBuffer.length / 1024).toFixed(0)} KB`);
      imageFound = true;
    }
  }

  if (textResponse) {
    console.log(`\n  Model text response: ${textResponse.slice(0, 200)}`);
  }

  if (!imageFound) {
    console.error("\nError: No image was generated in the response");
    console.error("Response parts:", JSON.stringify(responseParts, null, 2).slice(0, 500));
    process.exit(1);
  }

  console.log("\nDone!");
}

// --- Entry Point ---

const config = parseCliArgs();
generatePanel(config).catch((err) => {
  console.error("Generation failed:", err.message ?? err);
  process.exit(1);
});
