/**
 * generate-samples.ts
 *
 * Generates sample images for character/style candidates using Gemini API.
 * Reads character descriptions from markdown files and generates N sample
 * images for each in different poses/situations.
 *
 * Usage:
 *   bun run generate-samples.ts \
 *     --descriptions-dir ./candidates/characters \
 *     --output-dir ./candidates/characters/samples \
 *     --samples-per-candidate 3 \
 *     [--model gemini-2.5-flash-preview-image] \
 *     [--size 1K] \
 *     [--aspect-ratio 1:1] \
 *     [--reference-images ./refs/style1.png]
 *
 * Expects description files named option-a.md, option-b.md, option-c.md, etc.
 * Creates output directories: samples/option-a/, samples/option-b/, etc.
 */

import { GoogleGenAI, type GenerateContentConfig } from "@google/genai";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, basename, extname, dirname } from "path";
import { parseArgs } from "util";
import { execSync } from "child_process";

const SAMPLE_POSES = [
  "standing facing the viewer with a friendly expression, full body visible, simple background",
  "in a side profile view, doing their signature activity, showing key accessories",
  "sitting and looking contemplative, showing their emotional range, cozy setting",
  "excited and jumping or moving energetically, showing dynamic personality",
  "interacting with a smaller companion or object, showing their caring nature",
];

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      "descriptions-dir": { type: "string", short: "d" },
      "output-dir": { type: "string", short: "o" },
      "samples-per-candidate": { type: "string", short: "n" },
      model: { type: "string", short: "m" },
      size: { type: "string", short: "s" },
      "aspect-ratio": { type: "string", short: "a" },
      "reference-images": { type: "string", short: "r" },
      "system-prompt-file": { type: "string" },
    },
  });

  if (!values["descriptions-dir"]) {
    console.error("Error: --descriptions-dir is required");
    process.exit(1);
  }

  const descriptionsDir = resolve(values["descriptions-dir"]);
  if (!existsSync(descriptionsDir)) {
    console.error(`Descriptions directory not found: ${descriptionsDir}`);
    process.exit(1);
  }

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

  let systemPrompt: string | undefined;
  if (values["system-prompt-file"]) {
    const spPath = resolve(values["system-prompt-file"]);
    if (existsSync(spPath)) {
      systemPrompt = readFileSync(spPath, "utf-8").trim();
    }
  }

  return {
    descriptionsDir,
    outputDir: resolve(values["output-dir"] ?? join(descriptionsDir, "samples")),
    samplesPerCandidate: parseInt(values["samples-per-candidate"] ?? "3", 10),
    model: values.model ?? "gemini-3.1-flash-image-preview",
    imageSize: values.size ?? "1K",
    aspectRatio: values["aspect-ratio"] ?? "1:1",
    referenceImages,
    systemPrompt,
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

async function generateSample(
  client: GoogleGenAI,
  config: ReturnType<typeof parseCliArgs>,
  description: string,
  candidateName: string,
  poseDescription: string,
  sampleIndex: number,
): Promise<string | null> {
  const prompt = `${description}\n\nGenerate an image of this character: ${poseDescription}\n\nThe image should be in a comic/illustration style suitable for a mascot comic series. Make the character cute, appealing, and expressive.`;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  // Add reference images
  for (const imgPath of config.referenceImages) {
    const buffer = readFileSync(imgPath);
    parts.push({
      inlineData: {
        mimeType: getMimeType(imgPath),
        data: buffer.toString("base64"),
      },
    });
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
    if (!responseParts) return null;

    for (const part of responseParts) {
      if (part.inlineData?.data) {
        const outputDir = join(config.outputDir, candidateName);
        mkdirSync(outputDir, { recursive: true });

        const outputPath = join(outputDir, `pose-${sampleIndex + 1}.png`);
        const imageBuffer = Buffer.from(part.inlineData.data, "base64");
        writeFileSync(outputPath, imageBuffer);
        return outputPath;
      }
    }
  } catch (err: any) {
    console.error(`    Error generating sample: ${err.message ?? err}`);
  }

  return null;
}

async function main() {
  const config = parseCliArgs();

  const apiKey = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GOOGLE_API_KEY or GEMINI_API_KEY must be set");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey });

  // Find description files
  const descFiles = readdirSync(config.descriptionsDir)
    .filter((f) => f.endsWith(".md"))
    .sort();

  if (descFiles.length === 0) {
    console.error(`No .md files found in ${config.descriptionsDir}`);
    process.exit(1);
  }

  console.log(`Found ${descFiles.length} candidate descriptions`);
  console.log(`Generating ${config.samplesPerCandidate} samples each`);
  console.log(`Model: ${config.model}, Size: ${config.imageSize}, Aspect: ${config.aspectRatio}`);
  console.log(`Reference images: ${config.referenceImages.length}`);
  console.log(`Output: ${config.outputDir}\n`);

  mkdirSync(config.outputDir, { recursive: true });

  for (const descFile of descFiles) {
    const candidateName = basename(descFile, ".md");
    const description = readFileSync(join(config.descriptionsDir, descFile), "utf-8");

    console.log(`\n--- Candidate: ${candidateName} ---`);
    console.log(`  Description: ${description.slice(0, 80)}...`);

    for (let i = 0; i < config.samplesPerCandidate; i++) {
      const pose = SAMPLE_POSES[i % SAMPLE_POSES.length];
      console.log(`  Sample ${i + 1}/${config.samplesPerCandidate}: ${pose.slice(0, 60)}...`);

      const outputPath = await generateSample(
        client,
        config,
        description,
        candidateName,
        pose,
        i,
      );

      if (outputPath) {
        console.log(`    Saved: ${outputPath}`);
      } else {
        console.log(`    Failed to generate`);
      }
    }
  }

  console.log("\nAll samples generated.");

  // Create proxy images for APIs with image size limits
  const proxyMaxMb = process.env.IMAGE_PROXY_MAX_MB ?? "4";
  if (proxyMaxMb.toLowerCase() !== "unlimited" && parseFloat(proxyMaxMb) > 0) {
    console.log(`\nCreating proxy images (max ${proxyMaxMb}MB)...`);
    try {
      const scriptsDir = dirname(resolve(process.argv[1]));
      execSync(
        `bun run create-proxies.ts --input "${config.outputDir}" --max-mb ${proxyMaxMb} --recursive`,
        { cwd: scriptsDir, stdio: "inherit" },
      );
    } catch (err: any) {
      console.warn(`Warning: Proxy creation failed: ${err.message?.slice(0, 200)}`);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
