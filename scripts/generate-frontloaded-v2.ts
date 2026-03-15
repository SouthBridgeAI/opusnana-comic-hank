/**
 * generate-frontloaded-v2.ts
 *
 * Hybrid approach:
 * - Full scene descriptions + character specs + reference images in first message
 * - Per-panel requests include ONLY the text to render (captions + speech bubbles)
 *
 * This separates "what to draw" (background context) from "what text to show" (foreground request).
 */

import { GoogleGenAI } from "@google/genai";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, extname, basename, dirname } from "path";
import { parseArgs } from "util";
import { execSync } from "child_process";

function getMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".png": return "image/png";
    case ".jpg": case ".jpeg": return "image/jpeg";
    default: return "image/png";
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

/** Extract Caption and Speech bubble lines from a prompt */
function extractTextElements(promptText: string): string[] {
  const lines: string[] = [];
  for (const line of promptText.split("\n")) {
    const trimmed = line.trim();
    // Match Caption: *"text"* or Caption: "text"
    if (trimmed.startsWith("Caption:")) {
      const match = trimmed.match(/Caption:\s*\*?"?(.+?)"?\*?$/);
      if (match) lines.push(`Caption: ${match[1]}`);
    }
    // Match Speech bubble (Character): "text"
    if (trimmed.startsWith("Speech bubble")) {
      const match = trimmed.match(/Speech bubble\s*\([^)]*\):\s*"(.+?)"/);
      if (match) lines.push(`Speech: "${match[1]}"`);
    }
    // Match title text for cover
    if (trimmed.startsWith("Title text:") || trimmed.startsWith("Subtitle text:")) {
      lines.push(trimmed);
    }
  }
  return lines;
}

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      "prompts-dir": { type: "string", short: "p" },
      "output-dir": { type: "string", short: "o" },
      "reference-images": { type: "string", short: "r" },
      model: { type: "string", short: "m" },
      size: { type: "string", short: "s" },
      "aspect-ratio": { type: "string", short: "a" },
      "panels": { type: "string" }, // optional: comma-separated panel names to generate (e.g., "panel-07,panel-09")
    },
  });

  const referenceImages: string[] = [];
  if (values["reference-images"]) {
    for (const imgPath of values["reference-images"].split(",")) {
      const resolved = resolve(imgPath.trim());
      if (existsSync(resolved)) referenceImages.push(resolved);
    }
  }

  const panelFilter = values.panels ? values.panels.split(",").map(p => p.trim()) : null;

  return {
    promptsDir: resolve(values["prompts-dir"] ?? "."),
    outputDir: resolve(values["output-dir"] ?? "."),
    referenceImages,
    model: values.model ?? "gemini-3.1-flash-image-preview",
    imageSize: values.size ?? "2K",
    aspectRatio: values["aspect-ratio"] ?? "3:2",
    panelFilter,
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

  const promptFiles = sortPromptFiles(
    readdirSync(config.promptsDir).filter(f => f.endsWith(".md"))
  );

  mkdirSync(config.outputDir, { recursive: true });
  const panelsDir = join(config.outputDir, "panels");
  mkdirSync(panelsDir, { recursive: true });

  // Build full context (all strip descriptions)
  let fullContext = `# COMIC: "Too Many Threads" — Complete Storyboard\n\n`;
  fullContext += `You will generate a 14-page comic (1 cover + 13 strips). Each strip is a 2x2 grid of 4 panels.\n`;
  fullContext += `I will ask for one page at a time. Generate EXACTLY the page I ask for.\n\n`;
  fullContext += `## CRITICAL RULES\n`;
  fullContext += `- The ONLY visible text in each image should be the captions and speech bubbles I specify in my request.\n`;
  fullContext += `- Scene descriptions in this storyboard are INVISIBLE drawing instructions. NEVER render them as text.\n`;
  fullContext += `- ALL characters are INSECTS. NO humans.\n`;
  fullContext += `- Art style: hand-drawn storybook, soft watercolor, THICK linework, warm rounded designs\n`;
  fullContext += `- FONT: Clean, rounded, bold comic lettering. Captions in pale cream boxes. Speech bubbles white with bold black text.\n`;
  fullContext += `- The CHARACTER REFERENCE IMAGES define EXACTLY how Spool looks. Match her in EVERY panel.\n\n---\n\n`;

  // Build per-panel text summaries for the requests
  const panelTextMap: Map<string, string[]> = new Map();

  for (const promptFile of promptFiles) {
    const panelName = basename(promptFile, ".md");
    const promptText = readFileSync(join(config.promptsDir, promptFile), "utf-8").trim();
    fullContext += `# PAGE: ${panelName}\n\n${promptText}\n\n---\n\n`;
    panelTextMap.set(panelName, extractTextElements(promptText));
  }

  console.log(`\n=== FRONT-LOADED V2 (hybrid) ===`);
  console.log(`  Context: ${fullContext.length} chars`);
  console.log(`  Reference images: ${config.referenceImages.length}`);
  if (config.panelFilter) console.log(`  Generating only: ${config.panelFilter.join(", ")}`);
  console.log(``);

  // Create chat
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

  // FIRST MESSAGE: reference images + full context
  const firstParts: Array<any> = [];
  for (const imgPath of config.referenceImages) {
    const buffer = readFileSync(imgPath);
    firstParts.push({
      inlineData: { mimeType: getMimeType(imgPath), data: buffer.toString("base64") },
    });
    console.log(`  Ref: ${basename(imgPath)}`);
  }
  firstParts.push({ text: fullContext });

  console.log(`\n  Sending context...`);
  try {
    const resp = await chat.sendMessage({ message: firstParts });
    const ack = resp.candidates?.[0]?.content?.parts?.find((p: any) => p.text)?.text;
    if (ack) console.log(`  Model: ${ack.slice(0, 150)}\n`);
  } catch (err: any) {
    console.error(`  Context failed: ${err.message?.slice(0, 300)}`);
    process.exit(1);
  }

  // Save context for debugging
  writeFileSync(join(config.outputDir, "context-sent.md"), fullContext);

  // GENERATE panels with text-focused requests
  let successCount = 0;
  let failCount = 0;
  const chatLog: any[] = [];

  const panelsToGenerate = config.panelFilter
    ? promptFiles.filter(f => config.panelFilter!.includes(basename(f, ".md")))
    : promptFiles;

  for (const promptFile of panelsToGenerate) {
    const panelName = basename(promptFile, ".md");
    const outputPath = join(panelsDir, `${panelName}.png`);
    const pageLabel = panelName === "cover" ? "the cover page" : `strip ${panelName.replace("panel-", "")}`;
    const textElements = panelTextMap.get(panelName) ?? [];

    // Build the short request with text elements
    let request = `Please generate ${pageLabel}. Follow the storyboard exactly.\n\n`;
    request += `The ONLY text that should appear in this image:\n`;
    for (const el of textElements) {
      request += `- ${el}\n`;
    }
    request += `\nNo other text. No scene descriptions as text. Only the lines listed above.`;

    console.log(`  [${successCount + failCount + 1}/${panelsToGenerate.length}] ${panelName}`);
    console.log(`    Text elements: ${textElements.length}`);

    try {
      const response = await chat.sendMessage({ message: request });
      const responseParts = response.candidates?.[0]?.content?.parts;

      let imageFound = false;
      let responseText = "";
      for (const part of (responseParts ?? [])) {
        if (part.text) responseText += part.text;
        if (part.inlineData?.data) {
          const buf = Buffer.from(part.inlineData.data, "base64");
          writeFileSync(outputPath, buf);
          console.log(`    Saved: ${basename(outputPath)} (${(buf.length / 1024).toFixed(0)} KB)`);
          imageFound = true;
          successCount++;
          break;
        }
      }

      chatLog.push({
        panel: panelName,
        status: imageFound ? "success" : "no_image",
        request: request.slice(0, 500),
        textElements,
        responseText: responseText.slice(0, 200),
      });

      if (!imageFound) {
        console.error(`    No image. Text: ${responseText.slice(0, 200)}`);
        failCount++;
      }
    } catch (err: any) {
      console.error(`    Error: ${err.message?.slice(0, 200)}`);
      failCount++;
      chatLog.push({ panel: panelName, status: "error", error: err.message?.slice(0, 300) });
    }
  }

  writeFileSync(join(config.outputDir, "chat-log.json"), JSON.stringify(chatLog, null, 2));

  // Proxies
  try {
    execSync(`bun run create-proxies.ts --input "${panelsDir}" --max-mb 4`,
      { cwd: dirname(resolve(process.argv[1])), stdio: "inherit" });
  } catch { console.warn("Proxy creation failed (non-fatal)"); }

  console.log(`\n=== Done: ${successCount}/${panelsToGenerate.length} success, ${failCount} failed ===`);
  if (failCount > 0) process.exit(1);
}

main().catch(err => { console.error("Failed:", err.message ?? err); process.exit(1); });
