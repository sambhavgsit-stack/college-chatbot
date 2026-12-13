// OCR with Tesseract (English + Hindi). Language data comes from npm, so nothing is
// downloaded at runtime. Jobs run one at a time to stay within a small server's memory.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createWorker } = require("tesseract.js");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { imageSize } = require("image-size");
const config = require("../config");
const { httpError } = require("../errors");

const langDir = path.join(os.tmpdir(), "campus-ocr-lang");

function prepareLanguageData() {
  fs.mkdirSync(langDir, { recursive: true });
  for (const lang of config.ocrLangs.split("+")) {
    const file = `${lang}.traineddata.gz`;
    const root = path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
    fs.copyFileSync(path.join(root, "4.0.0_best_int", file), path.join(langDir, file));
  }
}

let workerPromise = null;
let idleTimer = null;
let queue = Promise.resolve();

function getWorker() {
  if (!workerPromise) {
    prepareLanguageData();
    workerPromise = createWorker(config.ocrLangs.split("+"), 1, { langPath: langDir, cacheMethod: "none", gzip: true })
      .catch(err => { workerPromise = null; throw err; });
  }
  return workerPromise;
}

async function shutdown() {
  clearTimeout(idleTimer);
  const pending = workerPromise;
  workerPromise = null;
  if (pending) await (await pending).terminate();
}

let waiting = 0;
const MAX_WAITING = 8;

// "prepare" runs inside the queue, so only one image is ever decoded at a time.
function recognize(buffer, prepare) {
  if (prepare && waiting >= MAX_WAITING) return Promise.reject(httpError(503, "The image reader is busy. Try again in a minute."));
  waiting++;
  const job = queue.then(async () => {
    clearTimeout(idleTimer);
    const input = prepare ? await prepare(buffer) : buffer;
    const worker = await getWorker();
    const { data } = await worker.recognize(input);
    idleTimer = setTimeout(() => shutdown().catch(() => {}), 60000);
    idleTimer.unref();
    return data.text.trim();
  });
  queue = job.catch(() => {}).finally(() => { waiting--; });
  return job;
}

const MAX_INPUT_PIXELS = 16e6;
const MAX_OUTPUT_PIXELS = 2.5e6;

// Greyscale and a sensible width improve recognition on phone photos and screenshots.
async function preprocess(buffer, maxPixels) {
  let size;
  try { size = imageSize(buffer); } catch { throw httpError(400, "That file is not a readable image."); }
  if (!["png", "jpg", "webp"].includes(size.type)) throw httpError(400, "Use a PNG, JPG or WEBP image.");
  if (size.width * size.height > maxPixels) throw httpError(400, `Image is too large. Use one under ${maxPixels / 1e6} megapixels.`);

  let image;
  try { image = await loadImage(buffer); } catch { throw httpError(400, "That file is not a readable image."); }
  // Upscale small images, but never beyond the pixel budget.
  const wanted = Math.min(Math.max(image.width, 1400), 2400) / image.width;
  const scale = Math.min(wanted, Math.sqrt(MAX_OUTPUT_PIXELS / (image.width * image.height)));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // transparent PNGs would otherwise turn black
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i + 1] = d[i + 2] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toBuffer("image/png");
}

const ocrImage = (buffer, maxPixels = MAX_INPUT_PIXELS) => recognize(buffer, input => preprocess(input, maxPixels));

module.exports = { ocrImage, recognize, shutdown };
