const router = require("express").Router();
const multer = require("multer");
const { Question } = require("../models");
const { limiter } = require("../middleware");
const { httpError } = require("../errors");
const { answer } = require("../rag/pipeline");
const { ocrImage } = require("../ingest/ocr");

const chatLimit = limiter(120, 1, "Too many messages. Please wait a minute.");
const ocrLimit = limiter(20, 1, "Too many images. Please wait a minute.");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

function readInput(body = {}) {
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) throw httpError(400, "Type a question first.");
  if (message.length > 1000) throw httpError(400, "Please keep your question under 1000 characters.");
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter(m => ["user", "assistant"].includes(m?.role) && typeof m.content === "string")
    .slice(-6)
    .map(m => ({ role: m.role, content: m.content.slice(0, 600) }));
  const attachment = typeof body.attachment === "string" ? body.attachment.slice(0, 4000) : "";
  return { message, history, attachment };
}

async function record(input, result, started) {
  if (result.smallTalk) return null;
  try {
    const saved = await Question.create({
      question: input.message, answered: result.answered, language: result.language,
      latencyMs: Date.now() - started, embedding: result.vector || [],
    });
    return String(saved._id);
  } catch (err) {
    console.error("Could not log question:", err.message);
    return null;
  }
}

const publicResult = (result, questionId) => ({
  reply: result.reply, answered: result.answered, sources: result.sources,
  suggestedDocs: result.suggestedDocs, questionId,
});

router.post("/chat", chatLimit, async (req, res) => {
  const input = readInput(req.body);
  const started = Date.now();
  let result;
  try { result = await answer(input); }
  catch (err) {
    console.error("Chat:", err.message);
    throw httpError(502, "The assistant is unavailable right now. Please try again shortly.");
  }
  res.json(publicResult(result, await record(input, result, started)));
});

// Same as /chat, streamed as Server-Sent Events so the answer appears as it is written.
router.post("/chat/stream", chatLimit, async (req, res) => {
  const input = readInput(req.body);
  const started = Date.now();
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
  const send = data => res.write(`data: ${JSON.stringify(data)}\n\n`);
  try {
    const result = await answer({ ...input, onToken: token => send({ token }) });
    send({ done: publicResult(result, await record(input, result, started)) });
  } catch (err) {
    console.error("Chat stream:", err.message);
    send({ error: "The assistant is unavailable right now. Please try again shortly." });
  }
  res.end();
});

// Reads the text in a student's photo, e.g. of a notice. The image is not stored.
router.post("/ocr", ocrLimit, upload.single("image"), async (req, res) => {
  if (!req.file) throw httpError(400, "Choose an image.");
  // Anonymous endpoint, so a tighter limit. The web app shrinks photos before sending.
  const text = await ocrImage(req.file.buffer, 5e6);
  if (!text) throw httpError(400, "No text found in that image. Try a sharper photo.");
  res.json({ text: text.slice(0, 4000) });
});

router.post("/feedback", chatLimit, async (req, res) => {
  const { questionId, value } = req.body || {};
  if (typeof questionId !== "string" || ![1, -1].includes(value)) throw httpError(400, "Invalid feedback.");
  await Question.findByIdAndUpdate(questionId, { feedback: value });
  res.json({ message: "Thanks for the feedback." });
});

module.exports = router;
