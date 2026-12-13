// Keeps the search index in memory and rebuilds it after the knowledge base changes.
// This suits one college's documents on one server instance.
const { Knowledge, Chunk } = require("../models");
const { buildIndex } = require("./retriever");

let cached = null;
const invalidate = () => { cached = null; };

async function load() {
  const [items, chunks] = await Promise.all([
    Knowledge.find({}, "name type downloadable cloudinaryUrl").lean(),
    Chunk.find().lean(),
  ]);
  const byId = new Map(items.map(i => [String(i._id), i]));
  return buildIndex(chunks.filter(c => byId.has(String(c.knowledgeId))).map(c => {
    const item = byId.get(String(c.knowledgeId));
    return {
      id: String(c._id),
      knowledgeId: String(c.knowledgeId),
      name: item.name,
      type: item.type,
      downloadable: Boolean(item.downloadable && item.cloudinaryUrl),
      page: c.page,
      text: c.text,
      embedding: c.embedding,
    };
  }));
}

function getIndex() {
  if (!cached) {
    const pending = load().catch(err => {
      if (cached === pending) cached = null;
      throw err;
    });
    cached = pending;
  }
  return cached;
}

module.exports = { getIndex, invalidate };
