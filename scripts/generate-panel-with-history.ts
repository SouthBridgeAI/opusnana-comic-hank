/**
 * generate-panel-with-history.ts
 *
 * Generates a panel using multi-turn conversation history.
 * Places existing panels as fake "assistant" outputs so the model
 * thinks it already generated them, anchoring style/font/characters.
 *
 * Usage:
 *   bun run generate-panel-with-history.ts \
 *     --prompt-file ./prompts/panel-13.md \
 *     --output ./output/panel-13.png \
 *     --history-panels cover.png,panel-02.png,panel-07.png,panel-10.png \
 *     [--size 2K] [--aspect-ratio 3:2] [--model gemini-3.1-flash-image-preview]
 */

import { GoogleGenAI, type Content } from "@google/genai";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname, basename, extname } from "path";
import { parseArgs } from "util";

function getMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".png": return "image/png";
    case ".jpg": case ".jpeg": return "image/jpeg";
    case ".webp": return "image/webp";
    default: return "image/png";
  }
}

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      "prompt-file": { type: "string" },
      output: { type: "string", short: "o" },
      "history-panels": { type: "string" },
      model: { type: "string", short: "m" },
      size: { type: "string", short: "s" },
      "aspect-ratio": { type: "string", short: "a" },
    },
  });

  if (!values["prompt-file"]) {
    console.error("Error: --prompt-file required");
    process.exit(1);
  }
  if (!values["history-panels"]) {
    console.error("Error: --history-panels required (comma-separated image paths)");
    process.exit(1);
  }

  const promptPath = resolve(values["prompt-file"]);
  const prompt = readFileSync(promptPath, "utf-8").trim();

  const historyPanels = values["history-panels"].split(",").map(p => {
    const resolved = resolve(p.trim());
    if (!existsSync(resolved)) {
      console.error(`History panel not found: ${resolved}`);
      process.exit(1);
    }
    return resolved;
  });

  return {
    prompt,
    outputPath: resolve(values.output ?? "./output.png"),
    historyPanels,
    model: values.model ?? "gemini-3.1-flash-image-preview",
    imageSize: values.size ?? "2K",
    aspectRatio: values["aspect-ratio"] ?? "3:2",
  };
}

async function main() {
  const config = parseCliArgs();

  const apiKey = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GOOGLE_API_KEY or GEMINI_API_KEY must be set");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey });

  // Use chat API: send reference panels as user messages, let model acknowledge,
  // then send the actual generation prompt.
  const chat = client.chats.create({
    model: config.model,
    config: {
      responseModalities: ["TEXT", "IMAGE"],
      imageConfig: {
        aspectRatio: config.aspectRatio as any,
        imageSize: config.imageSize as any,
      },
    },
  });

  // Send each history panel as a user message with the image
  for (let i = 0; i < config.historyPanels.length; i++) {
    const panelPath = config.historyPanels[i];
    const panelName = basename(panelPath, extname(panelPath));
    const buffer = readFileSync(panelPath);

    console.log(`  Sending history [${i + 1}/${config.historyPanels.length}]: ${panelName}`);

    const resp = await chat.sendMessage({
      message: [
        {
          inlineData: {
            mimeType: getMimeType(panelPath),
            data: buffer.toString("base64"),
          },
        },
        {
          text: `This is ${panelName} from our comic. Study the exact art style, font, thick linework, character designs, and panel layout. Match these EXACTLY when I ask you to generate the next panel.`,
        },
      ],
    });

    // Log model's text response (it won't generate an image for these)
    const ackText = resp.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
    if (ackText) console.log(`    Model: ${ackText.slice(0, 100)}`);
  }

  // Now send the actual generation prompt
  console.log(`\nGenerating with ${config.historyPanels.length} panels in context...`);
  console.log(`  Model: ${config.model}`);
  console.log(`  Size: ${config.imageSize}, Aspect: ${config.aspectRatio}\n`);

  const response = await chat.sendMessage({
    message: config.prompt,
  });

  const responseParts = response.candidates?.[0]?.content?.parts;
  if (!responseParts) {
    console.error("No response parts");
    console.error("Full response:", JSON.stringify(response, null, 2).slice(0, 500));
    process.exit(1);
  }

  let imageFound = false;
  for (const part of responseParts) {
    if (part.text) {
      console.log(`  Model text: ${part.text.slice(0, 200)}`);
    }
    if (part.inlineData?.data) {
      const outputDir = dirname(config.outputPath);
      if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });
      const imageBuffer = Buffer.from(part.inlineData.data, "base64");
      writeFileSync(config.outputPath, imageBuffer);
      console.log(`  Saved: ${config.outputPath} (${(imageBuffer.length / 1024).toFixed(0)} KB)`);
      imageFound = true;
    }
  }

  if (!imageFound) {
    console.error("No image in response. Parts:", JSON.stringify(responseParts.map(p => p.text ? "text" : "other"), null, 2));
    process.exit(1);
  }

  console.log("\nDone!");
}

main().catch(err => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
