/**
 * assemble-pdf.ts
 *
 * Assembles comic panel images into a PDF.
 * Each image becomes one full page, maintaining aspect ratio.
 *
 * Usage:
 *   bun run assemble-pdf.ts \
 *     --input ./final-panels \
 *     --output ./comic.pdf \
 *     [--page-width 1200] \
 *     [--page-height 896] \
 *     [--title "The Frognu Chronicles"] \
 *     [--author "Southbridge"]
 */

import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "fs";
import { join, resolve, extname, dirname } from "path";
import { parseArgs } from "util";

function parseCliArgs() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      "page-width": { type: "string" },
      "page-height": { type: "string" },
      title: { type: "string", short: "t" },
      author: { type: "string", short: "a" },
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
    outputPath: resolve(values.output ?? "./comic.pdf"),
    // PDF points: 72 points per inch. For a 1200x896 image at ~150 DPI:
    // width = 1200 / 150 * 72 = 576 pts, height = 896 / 150 * 72 = 430 pts
    // But we'll use the actual image dimensions as points for a 1:1 mapping
    pageWidth: parseInt(values["page-width"] ?? "0", 10), // 0 = use image dimensions
    pageHeight: parseInt(values["page-height"] ?? "0", 10),
    title: values.title ?? "Comic Book",
    author: values.author ?? "",
  };
}

function sortPanelFiles(files: string[]): string[] {
  // Sort so cover comes first, then panels in numeric order, then back page last
  return files.sort((a, b) => {
    const nameA = a.toLowerCase().replace(extname(a), "");
    const nameB = b.toLowerCase().replace(extname(b), "");

    // Cover always first
    if (nameA === "cover") return -1;
    if (nameB === "cover") return 1;

    // Back page always last
    if (nameA.includes("back")) return 1;
    if (nameB.includes("back")) return -1;

    // Extract numbers for numeric sort
    const numA = parseInt(nameA.replace(/\D/g, ""), 10);
    const numB = parseInt(nameB.replace(/\D/g, ""), 10);

    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return nameA.localeCompare(nameB);
  });
}

async function main() {
  const config = parseCliArgs();

  const imageExtensions = new Set([".png", ".jpg", ".jpeg"]);
  const allFiles = readdirSync(config.inputDir)
    .filter((f) => imageExtensions.has(extname(f).toLowerCase()));

  if (allFiles.length === 0) {
    console.error(`No image files found in ${config.inputDir}`);
    process.exit(1);
  }

  const sortedFiles = sortPanelFiles(allFiles);

  console.log(`Assembling PDF from ${sortedFiles.length} images`);
  console.log(`Title: ${config.title}`);
  console.log(`Output: ${config.outputPath}`);
  console.log(`Page order: ${sortedFiles.join(", ")}\n`);

  const pdfDoc = await PDFDocument.create();

  // Set metadata
  pdfDoc.setTitle(config.title);
  if (config.author) {
    pdfDoc.setAuthor(config.author);
  }
  pdfDoc.setCreationDate(new Date());

  for (const file of sortedFiles) {
    const filePath = join(config.inputDir, file);
    console.log(`  Adding: ${file}`);

    try {
      // Convert to PNG (pdf-lib works best with PNG/JPEG)
      const ext = extname(file).toLowerCase();
      let imageBytes: Uint8Array;

      if (ext === ".png") {
        imageBytes = readFileSync(filePath);
      } else {
        // Convert JPEG to PNG for consistent handling
        const pngBuffer = await sharp(filePath).png().toBuffer();
        imageBytes = new Uint8Array(pngBuffer);
      }

      // Get image dimensions
      const metadata = await sharp(filePath).metadata();
      if (!metadata.width || !metadata.height) {
        console.error(`    Could not read dimensions, skipping`);
        continue;
      }

      // Embed image
      let image;
      if (ext === ".png") {
        image = await pdfDoc.embedPng(imageBytes);
      } else {
        // Re-read as JPEG for embedding (more efficient)
        const jpegBytes = readFileSync(filePath);
        image = await pdfDoc.embedJpg(jpegBytes);
      }

      // Page dimensions = image dimensions (in points)
      // Using image pixels as points gives us a clean 1:1 mapping
      const pageWidth = config.pageWidth || metadata.width;
      const pageHeight = config.pageHeight || metadata.height;

      const page = pdfDoc.addPage([pageWidth, pageHeight]);

      // Scale image to fit page while maintaining aspect ratio
      const scaleX = pageWidth / metadata.width;
      const scaleY = pageHeight / metadata.height;
      const scale = Math.min(scaleX, scaleY);

      const drawWidth = metadata.width * scale;
      const drawHeight = metadata.height * scale;

      // Center image on page
      const x = (pageWidth - drawWidth) / 2;
      const y = (pageHeight - drawHeight) / 2;

      page.drawImage(image, {
        x,
        y,
        width: drawWidth,
        height: drawHeight,
      });

      console.log(`    ${metadata.width}x${metadata.height} → page ${pageWidth}x${pageHeight}`);
    } catch (err: any) {
      console.error(`    ERROR: ${err.message ?? err}`);
    }
  }

  // Save PDF
  const outputDir = dirname(config.outputPath);
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const pdfBytes = await pdfDoc.save();
  writeFileSync(config.outputPath, pdfBytes);

  const sizeMB = (pdfBytes.length / (1024 * 1024)).toFixed(1);
  console.log(`\nPDF saved: ${config.outputPath} (${sizeMB} MB, ${sortedFiles.length} pages)`);
}

main().catch((err) => {
  console.error("Failed:", err.message ?? err);
  process.exit(1);
});
