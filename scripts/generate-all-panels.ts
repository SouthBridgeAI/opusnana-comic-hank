/**
 * generate-all-panels.ts
 *
 * Reads per-panel prompt files from a prompts directory and generates
 * all panels via the Gemini API (Nano Banana 2). Creates a new iteration
 * directory for each run.
 *
 * Usage:
 *   bun run generate-all-panels.ts \
 *     --prompts-dir ./workspace/generation/prompts \
 *     --output-dir ./workspace/generation \
 *     [--model gemini-3.1-flash-image-preview] \
 *     [--size 2K] \
 *     [--aspect-ratio 3:2] \
 *     [--reference-images ./refs/style1.png,./refs/style2.png] \
 *     [--system-prompt-file ./prompts/image-gen-system.md] \
 *     [--use-cover-as-ref]
 *
 * Expects prompt files named: cover.md, panel-01.md ... panel-15.md
 * Creates: output-dir/iteration-N/panels/cover.png, panel-01.png, etc.
 *
 * With --use-cover-as-ref, the generated cover image is automatically
 * added as a reference image for all subsequent panel generations,
 * improving character/style consistency.
 */

import { GoogleGenAI, type GenerateContentConfig } from "@google/genai";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, extname, basename, dirname } from "path";
import { parseArgs } from "util";
import { execSync } from "child_process";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      "prompts-dir": { type: "string", short: "p" },
      "output-dir": { type: "string", short: "o" },
      model: { type: "string", short: "m" },
      size: { type: "string", short: "s" },
      "aspect-ratio": { type: "string", short: "a" },
      "reference-images": { type: "string", short: "r" },
      "system-prompt-file": { type: "string" },
      "use-cover-as-ref": { type: "boolean" },
      candidates: { type: "string", short: "n" },
    },
  });

  if (!values["prompts-dir"]) {
    console.error("Error: --prompts-dir is required");
    process.exit(1);
  }

  const promptsDir = resolve(values["prompts-dir"]);
  if (!existsSync(promptsDir)) {
    console.error(`Prompts directory not found: ${promptsDir}`);
    process.exit(1);
  }

  const referenceImages: string[] = [];
  if (values["reference-images"]) {
    for (const imgPath of values["reference-images"].split(",")) {
      const resolved = resolve(imgPath.trim());
      if (existsSync(resolved)) {
        referenceImages.push(resolved);
      } else {
        console.warn(`Warning: Reference image not found, skipping: ${resolved}`);
      }
    }
  }

  let systemPrompt: string | undefined;
  if (values["system-prompt-file"]) {
    const spPath = resolve(values["system-prompt-file"]);
    if (existsSync(spPath)) {
      systemPrompt = readFileSync(spPath, "utf-8").trim();
    }
  }

  return {
    promptsDir,
    outputDir: resolve(values["output-dir"] ?? "."),
    model: values.model ?? "gemini-3.1-flash-image-preview",
    imageSize: values.size ?? "2K",
    aspectRatio: values["aspect-ratio"] ?? "3:2",
    referenceImages,
    systemPrompt,
    useCoverAsRef: values["use-cover-as-ref"] ?? true,
  };
}

function getMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".png": return "image/png";
    case ".jpg": case ".jpeg": return "image/jpeg";
    case ".webp": return "image/webp";
    default: return "image/png";
  }
}

function getNextIterationDir(outputDir: string): string {
  const existing = readdirSync(outputDir)
    .filter((d) => d.startsWith("iteration-"))
    .map((d) => parseInt(d.replace("iteration-", ""), 10))
    .filter((n) => !isNaN(n))
    .sort((a, b) => a - b);

  const nextNum = existing.length > 0 ? existing[existing.length - 1] + 1 : 0;
  return join(outputDir, `iteration-${nextNum}`);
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

async function generateImage(
  client: GoogleGenAI,
  config: ReturnType<typeof parseCliArgs>,
  prompt: string,
  refImages: string[],
  outputPath: string,
): Promise<boolean> {
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  // Add reference images
  for (const imgPath of refImages) {
    try {
      const buffer = readFileSync(imgPath);
      parts.push({
        inlineData: {
          mimeType: getMimeType(imgPath),
          data: buffer.toString("base64"),
        },
      });
    } catch {
      console.warn(`    Warning: Could not read reference image: ${imgPath}`);
    }
  }

  parts.push({ text: prompt });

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

  try {
    const response = await client.models.generateContent({
      model: config.model,
      contents: [{ role: "user", parts }],
      config: genConfig,
    });

    const responseParts = response.candidates?.[0]?.content?.parts;
    if (!responseParts) {
      console.error("    No response parts");
      return false;
    }

    for (const part of responseParts) {
      if (part.inlineData?.data) {
        const imageBuffer = Buffer.from(part.inlineData.data, "base64");
        writeFileSync(outputPath, imageBuffer);
        console.log(`    Saved: ${basename(outputPath)} (${(imageBuffer.length / 1024).toFixed(0)} KB)`);
        return true;
      }
    }

    console.error("    No image in response");
    return false;
  } catch (err: any) {
    console.error(`    Generation error: ${err.message ?? err}`);
    return false;
  }
}

async function main() {
  const config = parseCliArgs();

  const apiKey = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GOOGLE_API_KEY or GEMINI_API_KEY must be set");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey });

  // Find prompt files
  const promptFiles = sortPromptFiles(
    readdirSync(config.promptsDir)
      .filter((f) => f.endsWith(".md"))
  );

  if (promptFiles.length === 0) {
    console.error(`No .md prompt files found in ${config.promptsDir}`);
    process.exit(1);
  }

  // Create iteration directory
  const iterDir = getNextIterationDir(config.outputDir);
  const panelsDir = join(iterDir, "panels");
  mkdirSync(panelsDir, { recursive: true });

  console.log(`\n=== Generating ${promptFiles.length} panels ===`);
  console.log(`Model: ${config.model}`);
  console.log(`Size: ${config.imageSize}, Aspect: ${config.aspectRatio}`);
  console.log(`Reference images: ${config.referenceImages.length}`);
  console.log(`Use cover as ref: ${config.useCoverAsRef}`);
  console.log(`Output: ${iterDir}\n`);

  let successCount = 0;
  let failCount = 0;

  // Use multi-turn chat for character consistency across panels.
  // Each generated panel stays in the conversation context, so the model
  // sees all previous panels when generating the next one.
  console.log(`  Using multi-turn chat mode for character consistency\n`);

  const chat = client.chats.create({
    model: config.model,
    config: {
      responseModalities: ["TEXT", "IMAGE"],
      imageConfig: {
        aspectRatio: config.aspectRatio as any,
        imageSize: config.imageSize as any,
      },
      ...(config.systemPrompt ? { systemInstruction: config.systemPrompt } : {}),
    },
  });

  for (const promptFile of promptFiles) {
    const panelName = basename(promptFile, ".md");
    const promptPath = join(config.promptsDir, promptFile);
    const prompt = readFileSync(promptPath, "utf-8").trim();
    const outputPath = join(panelsDir, `${panelName}.png`);

    console.log(`\n  [${successCount + failCount + 1}/${promptFiles.length}] ${panelName}`);
    console.log(`    Prompt: ${prompt.slice(0, 100)}...`);

    try {
      const response = await chat.sendMessage({ message: prompt });

      const responseParts = response.candidates?.[0]?.content?.parts;
      if (!responseParts) {
        console.error(`    No response parts`);
        failCount++;
        continue;
      }

      let imageFound = false;
      for (const part of responseParts) {
        if (part.inlineData?.data) {
          const imageBuffer = Buffer.from(part.inlineData.data, "base64");
          writeFileSync(outputPath, imageBuffer);
          console.log(`    Saved: ${basename(outputPath)} (${(imageBuffer.length / 1024).toFixed(0)} KB)`);
          imageFound = true;
          successCount++;
          break;
        }
      }

      if (!imageFound) {
        console.error(`    No image in response`);
        failCount++;
      }
    } catch (err: any) {
      console.error(`    Error: ${err.message?.slice(0, 200) ?? err}`);
      failCount++;

      // If we hit context limits, fall back to independent generation for remaining
      if (err.message?.includes("context") || err.message?.includes("token") || err.message?.includes("too long")) {
        console.log(`    >>> Context limit reached. Falling back to independent generation.`);
        // Generate remaining panels independently (without chat history)
        for (let i = promptFiles.indexOf(promptFile); i < promptFiles.length; i++) {
          const fallbackName = basename(promptFiles[i], ".md");
          const fallbackPrompt = readFileSync(join(config.promptsDir, promptFiles[i]), "utf-8").trim();
          const fallbackOutput = join(panelsDir, `${fallbackName}.png`);
          console.log(`\n  [fallback] ${fallbackName}`);
          const ok = await generateImage(client, config, fallbackPrompt, config.referenceImages, fallbackOutput);
          if (ok) successCount++; else failCount++;
        }
        break;
      }
    }
  }

  // Write generation metadata
  const metadata = {
    timestamp: new Date().toISOString(),
    model: config.model,
    imageSize: config.imageSize,
    aspectRatio: config.aspectRatio,
    referenceImages: config.referenceImages,
    usedCoverAsRef: config.useCoverAsRef,
    panels: promptFiles.map((f) => basename(f, ".md")),
    success: successCount,
    failed: failCount,
  };
  writeFileSync(
    join(iterDir, "metadata.json"),
    JSON.stringify(metadata, null, 2),
  );

  console.log(`\n=== Done! ===`);
  console.log(`  Success: ${successCount}/${promptFiles.length}`);
  console.log(`  Failed: ${failCount}/${promptFiles.length}`);
  console.log(`  Output: ${iterDir}`);

  // Create proxy images for APIs with image size limits
  const proxyMaxMb = process.env.IMAGE_PROXY_MAX_MB ?? "4";
  if (proxyMaxMb.toLowerCase() !== "unlimited" && parseFloat(proxyMaxMb) > 0) {
    console.log(`\nCreating proxy images (max ${proxyMaxMb}MB)...`);
    try {
      const scriptsDir = dirname(resolve(process.argv[1]));
      execSync(
        `bun run create-proxies.ts --input "${panelsDir}" --max-mb ${proxyMaxMb}`,
        { cwd: scriptsDir, stdio: "inherit" },
      );
    } catch (err: any) {
      console.warn(`Warning: Proxy creation failed: ${err.message?.slice(0, 200)}`);
      // Non-fatal — agent can still try to read originals directly
    }
  } else {
    console.log(`\nProxy creation: ${proxyMaxMb === "unlimited" ? "disabled (unlimited)" : "disabled (max-mb=0)"}`);
  }

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
