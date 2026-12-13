const router = require("express").Router();
const multer = require("multer");
const path = require("path");
const cloudinary = require("cloudinary").v2;
const config = require("../config");
const { Knowledge, Chunk } = require("../models");
const { verifyToken, requireRole } = require("../middleware");
const { httpError } = require("../errors");
const { extract, SUPPORTED } = require("../ingest/extract");
const { indexItem } = require("../ingest");
const { invalidate } = require("../rag/store");
const { retrieve } = require("../rag/pipeline");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const staff = [verifyToken, requireRole("admin", "faculty")];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxFileMb * 1024 * 1024, files: 1 } });

function uploadToCloudinary(buffer, name) {
  return new Promise((resolve, reject) => {
    const safe = name.replace(/[^\w.-]+/g, "_");
    cloudinary.uploader.upload_stream(
      { resource_type: "raw", folder: "college-chatbot", public_id: `${Date.now()}-${safe}` },
      (err, result) => (err ? reject(err) : resolve(result)),
    ).end(buffer);
  });
}

router.post("/upload", ...staff, upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) throw httpError(400, "Choose a file to upload.");
  // Browsers send UTF-8 filenames that multer reads as latin1; this restores Hindi names.
  const name = Buffer.from(file.originalname, "latin1").toString("utf8");
  if (!SUPPORTED.includes(path.extname(name).toLowerCase())) {
    throw httpError(400, "Unsupported file type. Use PDF, DOCX, TXT, PNG, JPG or WEBP.");
  }

  const { pages, ocrPages, skippedPages } = await extract(file.buffer, name);
  const content = pages.join("\n\n").trim();
  if (content.replace(/\s/g, "").length < 10) {
    throw httpError(400, "No readable text found. Try a sharper scan or photo.");
  }

  // MongoDB documents are capped at 16 MB, and the text is stored twice.
  if (content.length > 2_000_000) throw httpError(400, "That document has too much text. Split it into smaller files.");

  const downloadable = req.body.downloadable === "true";
  let stored = null;
  if (downloadable) {
    try { stored = await uploadToCloudinary(file.buffer, name); }
    catch (err) {
      console.error("Cloudinary:", err.message);
      throw httpError(502, "File storage failed. Try again, or upload without allowing download.");
    }
  }

  const item = await Knowledge.create({
    type: "document", name, content, pages, ocrPages, downloadable,
    uploadedBy: req.user.name, uploadedById: req.user.id,
    cloudinaryUrl: stored?.secure_url, cloudinaryPublicId: stored?.public_id,
  });
  try {
    await indexItem(item);
  } catch (err) {
    await Knowledge.deleteOne({ _id: item._id });
    await Chunk.deleteMany({ knowledgeId: item._id });
    throw err;
  }

  const ocrNote = ocrPages ? `, ${ocrPages} page(s) read with OCR` : "";
  const skipNote = skippedPages ? `. ${skippedPages} scanned page(s) were skipped (limit ${config.ocrMaxPages})` : "";
  res.json({ message: `${name} uploaded: ${item.chunkCount} passages indexed${ocrNote}${skipNote}.` });
});

router.post("/faq", ...staff, async (req, res) => {
  const question = String(req.body?.question || "").trim();
  const answer = String(req.body?.answer || "").trim();
  if (!question || !answer) throw httpError(400, "Both question and answer are required.");
  if (question.length + answer.length > 4000) throw httpError(400, "That FAQ is too long. Upload it as a document instead.");
  const item = await Knowledge.create({
    type: "faq", name: question.slice(0, 120), content: `Question: ${question}\nAnswer: ${answer}`,
    uploadedBy: req.user.name, uploadedById: req.user.id,
  });
  await indexItem(item);
  res.json({ message: "FAQ added successfully!" });
});

router.get("/knowledge", ...staff, async (req, res) => {
  const items = await Knowledge.find({}, "-content -pages").sort({ uploadedAt: -1 }).lean();
  res.json({
    total: items.length,
    items: items.map(i => ({
      id: i._id, type: i.type, name: i.name, uploadedBy: i.uploadedBy, uploadedAt: i.uploadedAt,
      downloadable: i.downloadable, chunkCount: i.chunkCount, ocrPages: i.ocrPages,
      semantic: Boolean(i.indexedWith && i.indexedWith !== "keyword"),
      canDelete: req.user.role === "admin" || i.uploadedById === req.user.id,
    })),
  });
});

router.delete("/knowledge/:id", ...staff, async (req, res) => {
  const item = await Knowledge.findById(req.params.id);
  if (!item) throw httpError(404, "Not found");
  if (req.user.role !== "admin" && item.uploadedById !== req.user.id) {
    throw httpError(403, "Only an admin can delete someone else's upload.");
  }
  if (item.cloudinaryPublicId) {
    await cloudinary.uploader.destroy(item.cloudinaryPublicId, { resource_type: "raw" })
      .catch(err => console.error("Cloudinary delete:", err.message));
  }
  await Chunk.deleteMany({ knowledgeId: item._id });
  await item.deleteOne();
  invalidate();
  res.json({ message: `Deleted ${item.name}.` });
});

// Shows what the retriever finds for a question, without calling the language model.
router.post("/retrieve", ...staff, async (req, res) => {
  const query = String(req.body?.query || "").trim().slice(0, 500);
  if (!query) throw httpError(400, "Type a question to test.");
  const started = Date.now();
  const { results, vectors, vectorDb } = await retrieve([query]);
  res.json({
    mode: vectors ? "hybrid" : "keyword",
    vectorDb: vectors ? vectorDb : null,
    tookMs: Date.now() - started,
    results: results.map(r => ({
      name: r.chunk.name, page: r.chunk.page, text: r.chunk.text,
      fused: r.score, keyword: r.keyword, similarity: r.similarity,
    })),
  });
});

router.get("/download/:id", async (req, res) => {
  const item = await Knowledge.findById(req.params.id);
  if (!item) throw httpError(404, "File not found");
  if (!item.downloadable) throw httpError(403, "This file is not available for download");
  if (!item.cloudinaryUrl) throw httpError(404, "File not available");
  res.redirect(item.cloudinaryUrl);
});

module.exports = router;
