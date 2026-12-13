const test = require("node:test");
const assert = require("node:assert");
process.env.EMBEDDINGS = "off";
process.env.JWT_SECRET = "test";

const { chunkText, chunkPages } = require("../src/rag/chunk");
const { buildIndex, search, tokenize } = require("../src/rag/retriever");
const { detectLanguage, smallTalk } = require("../src/rag/language");
const { toSources } = require("../src/rag/pipeline");
const { groupQuestions } = require("../src/analytics");

test("chunks respect the size limit and keep every sentence", () => {
  const text = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} about the college.`).join(" ");
  const chunks = chunkText(text, { size: 200, overlap: 50 });
  assert.ok(chunks.length > 5);
  assert.ok(chunks.every(c => c.length <= 201));
  for (let i = 0; i < 60; i++) assert.ok(chunks.some(c => c.includes(`number ${i} about`)));
});

test("page numbers are kept for multi-page documents only", () => {
  assert.deepStrictEqual(chunkPages(["one", "two"]).map(c => c.page), [1, 2]);
  assert.strictEqual(chunkPages(["only"])[0].page, null);
});

test("Hindi words stay whole when tokenised", () => {
  assert.deepStrictEqual(tokenize("परीक्षा फीस"), ["परीक्षा", "फीस"]);
});

const index = buildIndex([
  { id: "1", name: "Fees", text: "The tuition fee is payable in July." },
  { id: "2", name: "Hostel", text: "Residents return by 9:30 PM." },
]);

test("keyword search ranks the matching passage and ignores unrelated questions", () => {
  assert.strictEqual(search(index, ["tuition fees"], null)[0].chunk.id, "1");
  assert.strictEqual(search(index, ["swimming pool"], null).length, 0);
});

test("vector similarity finds a passage with no shared words", () => {
  const withVectors = buildIndex([
    { id: "a", name: "A", text: "alpha", embedding: [1, 0] },
    { id: "b", name: "B", text: "beta", embedding: [0, 1] },
  ]);
  assert.deepStrictEqual(search(withVectors, ["zzz"], [[0, 1]]).map(r => r.chunk.id), ["b"]);
});

test("language detection and greetings", () => {
  assert.strictEqual(detectLanguage("When are the exams?"), "english");
  assert.strictEqual(detectLanguage("exam kab hai"), "hinglish");
  assert.strictEqual(detectLanguage("scholarship form last date kya"), "hinglish");
  assert.strictEqual(detectLanguage("परीक्षा कब है"), "hindi");
  assert.ok(smallTalk("hello!"));
  assert.strictEqual(smallTalk("hello, when is the exam?"), null);
});

test("only cited passages are returned as sources", () => {
  const results = [1, 2].map(i => ({ chunk: { knowledgeId: String(i), name: `Doc${i}`, text: "t" } }));
  assert.deepStrictEqual(toSources(results, "Yes [2].").map(s => s.name), ["Doc2"]);
});

test("repeated questions are grouped", () => {
  const groups = groupQuestions(["Exam date?", "exam date", "Hostel fee"].map(question => ({ question, answered: true, askedAt: new Date() })));
  assert.deepStrictEqual(groups.map(g => g.count), [2, 1]);
});
