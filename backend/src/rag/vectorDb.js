// MongoDB Atlas Vector Search: the vectors stored with each passage are searched by
// the database's own index. Returns null whenever Atlas cannot answer (local MongoDB,
// index still building, error), and the caller then compares vectors in memory.
const config = require("../config");
const { Chunk } = require("../models");

// One index per vector size, so switching embedding model does not clash.
const indexName = dimensions => `chunk_vectors_${dimensions}`;

const definition = dimensions => ({
  fields: [{ type: "vector", path: "embedding", numDimensions: dimensions, similarity: "cosine" }],
});

const states = new Map(); // dimensions -> { ready, checkedAt, retryMs }

async function check(dimensions) {
  const name = indexName(dimensions);
  const [found] = await Chunk.collection.listSearchIndexes(name).toArray();
  if (found) return { ready: Boolean(found.queryable), retryMs: 30 * 1000 };
  await Chunk.collection.createSearchIndex({ name, type: "vectorSearch", definition: definition(dimensions) });
  console.log(`Creating Atlas vector index ${name} (takes about a minute)`);
  return { ready: false, retryMs: 30 * 1000 };
}

async function isReady(dimensions) {
  if (config.vectorDb === "memory") return false;
  const state = states.get(dimensions);
  if (state && (state.ready || Date.now() - state.checkedAt < state.retryMs)) return state.ready;
  let next;
  try {
    next = await check(dimensions);
  } catch (err) {
    console.warn("Atlas Vector Search unavailable, searching in memory:", err.message);
    next = { ready: false, retryMs: 10 * 60 * 1000 };
  }
  states.set(dimensions, { ...next, checkedAt: Date.now() });
  return next.ready;
}

async function vectorSearch(vector, limit = 20) {
  if (!(await isReady(vector.length))) return null;
  try {
    const hits = await Chunk.aggregate([
      { $vectorSearch: { index: indexName(vector.length), path: "embedding", queryVector: vector, numCandidates: limit * 10, limit } },
      { $project: { _id: 1, score: { $meta: "vectorSearchScore" } } },
    ]);
    // Atlas reports (1 + cosine) / 2; convert back so thresholds mean the same everywhere.
    return hits.length ? hits.map(h => ({ id: String(h._id), score: 2 * h.score - 1 })) : null;
  } catch (err) {
    console.warn("Vector search failed, searching in memory:", err.message);
    states.delete(vector.length);
    return null;
  }
}

// Creates the index at startup so it is ready before the first question.
async function prepareVectorDb() {
  const sample = await Chunk.findOne({ "embedding.0": { $exists: true } }, "embedding").lean();
  if (sample) await isReady(sample.embedding.length);
}

const reset = () => states.clear();

module.exports = { vectorSearch, prepareVectorDb, definition, indexName, reset };
