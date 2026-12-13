// Hybrid retrieval: BM25 keyword ranking and vector similarity, merged with
// weighted Reciprocal Rank Fusion (RRF). Vector ranks count for more, because keyword
// search cannot match a Hindi question to an English document.
const STOPWORDS = new Set(("a an the is are was were be been of to in on at for and or with from by as it this that these those " +
  "what when where which who how why can could do does did will would shall should i my me we our you your please tell about " +
  "kya hai hain ka ki ke ko se me mein par kab kahan kaise kitna kitni kitne kaun batao bataiye mujhe mera meri hota hoti " +
  "है हैं का की के को से में पर कब कहाँ कैसे कितना कितनी क्या और").split(" "));

function tokenize(text) {
  return (String(text).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])
    .filter(w => !STOPWORDS.has(w))
    .map(w => (/^[a-z]{4,}s$/.test(w) && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

function buildIndex(chunks) {
  const documentFrequency = new Map();
  let totalLength = 0;
  const entries = chunks.map(chunk => {
    const tokens = tokenize(`${chunk.name} ${chunk.text}`);
    const termFrequency = new Map();
    for (const t of tokens) termFrequency.set(t, (termFrequency.get(t) || 0) + 1);
    for (const t of termFrequency.keys()) documentFrequency.set(t, (documentFrequency.get(t) || 0) + 1);
    totalLength += tokens.length;
    return { chunk, termFrequency, length: tokens.length };
  });
  return { entries, documentFrequency, averageLength: entries.length ? totalLength / entries.length : 1 };
}

function bm25(index, query, k1 = 1.4, b = 0.75) {
  const terms = [...new Set(tokenize(query))];
  const n = index.entries.length;
  return index.entries.map(entry => {
    let score = 0;
    for (const term of terms) {
      const tf = entry.termFrequency.get(term);
      if (!tf) continue;
      const df = index.documentFrequency.get(term);
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      score += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * entry.length / index.averageLength));
    }
    return { chunk: entry.chunk, score };
  }).filter(r => r.score > 0).sort((x, y) => y.score - x.score);
}

// Vectors are normalised, so the dot product is the cosine similarity.
function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function vectorRank(index, queryVector) {
  return index.entries
    .filter(e => e.chunk.embedding && e.chunk.embedding.length === queryVector.length)
    .map(e => ({ chunk: e.chunk, score: dot(queryVector, e.chunk.embedding) }))
    .sort((x, y) => y.score - x.score);
}

/**
 * @param queries  search strings (the original question and, optionally, its English rewrite)
 * @param vectors  one embedding per query, or null when embeddings are unavailable
 * @param vectorHits  optional per-query results from the vector database
 * @param mode     "hybrid" | "keyword" | "vector" (the last two are used by the evaluation script)
 */
function search(index, queries, vectors, { topK = 5, minSimilarity = 0.78, mode = "hybrid", rrfK = 60, keywordWeight = 0.5, vectorHits } = {}) {
  const byId = new Map(index.entries.map(e => [e.chunk.id, e.chunk]));
  // Ranking from the vector database if it answered, otherwise computed here.
  const nearest = i => vectorHits?.[i]
    ? vectorHits[i].filter(h => byId.has(h.id)).map(h => ({ chunk: byId.get(h.id), score: h.score }))
    : vectorRank(index, vectors[i]);
  const fused = new Map();
  const add = (results, field, weight) => results.slice(0, 20).forEach((r, rank) => {
    const item = fused.get(r.chunk.id) || { chunk: r.chunk, score: 0, keyword: 0, similarity: null };
    item.score += weight / (rrfK + rank + 1);
    item[field] = Math.max(item[field] || 0, r.score);
    fused.set(r.chunk.id, item);
  });

  queries.forEach((query, i) => {
    if (mode !== "vector") add(bm25(index, query), "keyword", keywordWeight);
    if (mode !== "keyword" && vectors?.[i]) add(nearest(i), "similarity", 1);
  });

  return [...fused.values()]
    .filter(r => r.keyword > 0 || (r.similarity ?? 0) >= minSimilarity)
    .sort((x, y) => y.score - x.score)
    .slice(0, topK);
}

module.exports = { tokenize, buildIndex, bm25, search, dot };
