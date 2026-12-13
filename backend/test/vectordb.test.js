const test = require("node:test");
const assert = require("node:assert");
process.env.EMBEDDINGS = "off";
process.env.JWT_SECRET = "test";

const { Chunk } = require("../src/models");
const { vectorSearch, reset } = require("../src/rag/vectorDb");
const { buildIndex, search } = require("../src/rag/retriever");

// Atlas cannot run here, so its two collection methods are faked.
function fakeAtlas({ indexes = [], hits = [] }) {
  const calls = { created: [], pipelines: [] };
  Chunk.collection.listSearchIndexes = () => ({ toArray: async () => indexes });
  Chunk.collection.createSearchIndex = async spec => calls.created.push(spec);
  Chunk.aggregate = async pipeline => { calls.pipelines.push(pipeline); return hits; };
  reset();
  return calls;
}

test("creates a missing index and falls back until it is ready", async () => {
  const calls = fakeAtlas({});
  assert.strictEqual(await vectorSearch([1, 0]), null);
  assert.strictEqual(calls.created[0].name, "chunk_vectors_2");
  assert.strictEqual(calls.created[0].definition.fields[0].numDimensions, 2);
});

test("queries a ready index and converts Atlas scores to cosine", async () => {
  const calls = fakeAtlas({ indexes: [{ queryable: true }], hits: [{ _id: "a", score: 0.9 }] });
  const [hit] = await vectorSearch([1, 0]);
  assert.strictEqual(hit.id, "a");
  assert.ok(Math.abs(hit.score - 0.8) < 1e-9);
  assert.strictEqual(calls.pipelines[0][0].$vectorSearch.index, "chunk_vectors_2");
});

test("falls back when the database has no vector search", async () => {
  fakeAtlas({});
  Chunk.collection.listSearchIndexes = () => ({ toArray: async () => { throw new Error("not supported"); } });
  assert.strictEqual(await vectorSearch([1, 0]), null);
});

test("retriever uses database hits and ignores deleted passages", () => {
  const index = buildIndex([{ id: "a", name: "A", text: "alpha" }, { id: "b", name: "B", text: "beta" }]);
  const results = search(index, ["zzz"], [[1, 0]], { vectorHits: [[{ id: "gone", score: 0.99 }, { id: "b", score: 0.9 }]] });
  assert.deepStrictEqual(results.map(r => r.chunk.id), ["b"]);
});
