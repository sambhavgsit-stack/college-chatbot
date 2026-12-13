// Multilingual sentence embeddings, from a local model or the Gemini API. Returns null
// when unavailable, and retrieval then falls back to keyword search only.
const config = require("../config");

let extractorPromise = null;
let failedAt = 0;

async function load() {
  const { pipeline, env } = await import("@huggingface/transformers");
  if (config.modelPath) {
    env.localModelPath = config.modelPath;
    env.allowRemoteModels = false;
  }
  return pipeline("feature-extraction", config.embeddingModel, {
    dtype: "q8",
    session_options: { enableCpuMemArena: false, enableMemPattern: false },
  });
}

async function getExtractor() {
  if (failedAt && Date.now() - failedAt < 5 * 60 * 1000) return null;
  if (!extractorPromise) extractorPromise = load();
  try {
    return await extractorPromise;
  } catch (err) {
    extractorPromise = null;
    failedAt = Date.now();
    console.error("Embedding model unavailable, using keyword search only:", err.message);
    return null;
  }
}

// E5 models expect a "query: " or "passage: " prefix.
async function embedLocal(texts, kind) {
  const extractor = await getExtractor();
  if (!extractor) return null;
  const vectors = [];
  // Small batches keep peak memory down.
  for (let i = 0; i < texts.length; i += 2) {
    const batch = texts.slice(i, i + 2).map(t => `${kind}: ${t}`);
    const output = await extractor(batch, { pooling: "mean", normalize: true });
    vectors.push(...output.tolist());
  }
  return vectors;
}

const normalise = v => {
  const length = Math.hypot(...v) || 1;
  return v.map(x => x / length);
};

async function embedGemini(texts, kind) {
  const model = `models/${config.embeddingModel}`;
  const vectors = [];
  for (let i = 0; i < texts.length; i += 50) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiApiKey },
      body: JSON.stringify({
        requests: texts.slice(i, i + 50).map(text => ({
          model,
          content: { parts: [{ text }] },
          embedContentConfig: { taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT", outputDimensionality: 768 },
        })),
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Gemini ${response.status}: ${(await response.text()).slice(0, 200)}`);
    const data = await response.json();
    // Shortened Gemini vectors are not unit length; similarity here assumes they are.
    vectors.push(...data.embeddings.map(e => normalise(e.values)));
  }
  return vectors;
}

async function embed(texts, kind) {
  if (config.embeddings === "off" || !texts.length) return null;
  try {
    return config.embeddings === "gemini" ? await embedGemini(texts, kind) : await embedLocal(texts, kind);
  } catch (err) {
    console.error("Embedding failed, using keyword search only:", err.message);
    return null;
  }
}

const embeddingId = () => (config.embeddings === "off" ? "keyword" : config.embeddingModel);

module.exports = { embed, embeddingId };
