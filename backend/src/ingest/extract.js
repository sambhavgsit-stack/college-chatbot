// Turns an uploaded file into a list of page texts.
const path = require("path");
const mammoth = require("mammoth");
const { createCanvas } = require("@napi-rs/canvas");
const config = require("../config");
const { httpError } = require("../errors");
const { ocrImage, recognize } = require("./ocr");

const IMAGE_TYPES = [".png", ".jpg", ".jpeg", ".webp"];
const SUPPORTED = [".pdf", ".docx", ".txt", ...IMAGE_TYPES];
const pdfjsRoot = path.dirname(require.resolve("pdfjs-dist/package.json"));

async function renderPage(page) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(2.5, 2400 / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
  return canvas.toBuffer("image/png");
}

async function extractPdf(buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    standardFontDataUrl: path.join(pdfjsRoot, "standard_fonts") + path.sep,
    cMapUrl: path.join(pdfjsRoot, "cmaps") + path.sep,
    wasmUrl: path.join(pdfjsRoot, "wasm") + path.sep,
    cMapPacked: true,
    isEvalSupported: false,
    verbosity: 0,
  });
  let pdf;
  try { pdf = await task.promise; } catch { throw httpError(400, "Could not open that PDF (damaged or password protected)."); }

  const pages = [];
  let ocrPages = 0;
  let skippedPages = 0;
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      let text = content.items.map(i => i.str + (i.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim();
      // Almost no selectable text means the page is probably a scan.
      if (text.replace(/\s/g, "").length < 40) {
        if (ocrPages < config.ocrMaxPages) {
          const scanned = await recognize(await renderPage(page));
          ocrPages++;
          if (scanned.length > text.length) text = scanned;
        } else {
          skippedPages++;
        }
      }
      pages.push(text);
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return { pages, ocrPages, skippedPages };
}

async function extract(buffer, filename) {
  const ext = path.extname(filename).toLowerCase();
  const result = pages => ({ pages, ocrPages: 0, skippedPages: 0 });
  if (ext === ".pdf") return extractPdf(buffer);
  if (ext === ".docx") {
    try { return result([(await mammoth.extractRawText({ buffer })).value]); }
    catch { throw httpError(400, "Could not read that DOCX file."); }
  }
  if (ext === ".txt") return result([buffer.toString("utf8")]);
  if (IMAGE_TYPES.includes(ext)) return { pages: [await ocrImage(buffer)], ocrPages: 1, skippedPages: 0 };
  throw httpError(400, "Unsupported file type. Use PDF, DOCX, TXT, PNG, JPG or WEBP.");
}

module.exports = { extract, SUPPORTED, IMAGE_TYPES };
