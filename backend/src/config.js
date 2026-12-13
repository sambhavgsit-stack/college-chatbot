const crypto = require("crypto");

const num = (value, fallback) => (Number.isFinite(Number(value)) && value !== "" && value !== undefined ? Number(value) : fallback);

if (!process.env.JWT_SECRET) {
  console.warn("JWT_SECRET is not set: using a random one, so logins reset on every restart.");
}

// "gemini" (hosted, almost no server memory), "local" (needs about 600 MB RAM) or "off".
// Render's free instance has 512 MB, so the local model is never the default there.
const embeddings = ["gemini", "local", "off"].includes(process.env.EMBEDDINGS)
  ? process.env.EMBEDDINGS
  : process.env.GEMINI_API_KEY ? "gemini" : process.env.RENDER ? "off" : "local";

module.exports = {
  port: num(process.env.PORT, 5001),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex"),
  corsOrigins: (process.env.CORS_ORIGINS || "https://college-chatbot-tan.vercel.app,http://localhost:3000")
    .split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean),

  groqApiKey: process.env.GROQ_API_KEY,
  chatModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  rewriteModel: process.env.GROQ_REWRITE_MODEL || "openai/gpt-oss-20b",

  embeddings,
  // "atlas" uses Atlas Vector Search when the database supports it; "memory" never does.
  vectorDb: process.env.VECTOR_DB === "memory" ? "memory" : "atlas",
  geminiApiKey: process.env.GEMINI_API_KEY,
  embeddingModel: process.env.EMBEDDING_MODEL || (embeddings === "gemini" ? "gemini-embedding-001" : "Xenova/multilingual-e5-small"),
  // Folder holding a pre-downloaded model, for machines that cannot reach Hugging Face.
  modelPath: process.env.MODEL_PATH,

  chunkSize: num(process.env.CHUNK_SIZE, 900),
  chunkOverlap: num(process.env.CHUNK_OVERLAP, 150),
  topK: num(process.env.TOP_K, 5),
  // Similarity scales differ between models. Lenient on purpose: the LLM also rejects off-topic passages.
  minSimilarity: num(process.env.MIN_SIMILARITY, embeddings === "gemini" ? 0.55 : 0.76),

  maxFileMb: num(process.env.MAX_FILE_MB, 10),
  ocrMaxPages: num(process.env.OCR_MAX_PAGES, 15),
  ocrLangs: process.env.OCR_LANGS || "eng+hin",
};
