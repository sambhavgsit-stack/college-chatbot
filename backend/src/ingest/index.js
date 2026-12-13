// Chunk, embed and store a knowledge item.
const config = require("../config");
const { Knowledge, Chunk } = require("../models");
const { chunkPages } = require("../rag/chunk");
const { embed, embeddingId } = require("../rag/embeddings");
const { invalidate } = require("../rag/store");

async function indexItem(item) {
  const pages = item.pages?.length ? [...item.pages] : [item.content || ""];
  const options = { size: config.chunkSize, overlap: config.chunkOverlap };
  // An FAQ is one unit: splitting it would separate the question from its answer.
  const chunks = item.type === "faq" ? [{ text: item.content, page: null }] : chunkPages(pages, options);
  const vectors = await embed(chunks.map(c => (item.type === "faq" ? c.text : `${item.name}\n${c.text}`)), "passage");

  await Chunk.deleteMany({ knowledgeId: item._id });
  await Chunk.insertMany(chunks.map((c, i) => ({
    knowledgeId: item._id, index: i, page: c.page, text: c.text, embedding: vectors?.[i] || [],
  })));
  item.chunkCount = chunks.length;
  item.indexedWith = vectors ? embeddingId() : "keyword";
  await item.save();
  invalidate();
  return item;
}

async function reindexStale({ force = false } = {}) {
  const filter = force ? {} : { indexedWith: { $ne: embeddingId() } };
  const ids = await Knowledge.find(filter, "_id").lean();
  for (const { _id } of ids) {
    const item = await Knowledge.findById(_id);
    if (item) await indexItem(item);
  }
  if (ids.length) console.log(`Indexed ${ids.length} knowledge item(s)`);
  return ids.length;
}

module.exports = { indexItem, reindexStale };
