// Measures retrieval quality on the sample corpus. Needs no database or API key.
//   npm run evaluate
const fs = require("fs");
const path = require("path");
const config = require("../src/config");
const { chunkText } = require("../src/rag/chunk");
const { embed } = require("../src/rag/embeddings");
const { buildIndex, search } = require("../src/rag/retriever");

async function main() {
  const dir = path.join(__dirname, "../eval/documents");
  const size = Number(process.env.EVAL_CHUNK_SIZE) || 300;
  const chunks = fs.readdirSync(dir).sort().flatMap(file =>
    chunkText(fs.readFileSync(path.join(dir, file), "utf8"), { size, overlap: 60 })
      .map((text, i) => ({ id: `${file}-${i}`, name: file.replace(/_/g, " ").replace(".txt", ""), text })));
  const vectors = await embed(chunks.map(c => `${c.name}\n${c.text}`), "passage");
  chunks.forEach((c, i) => { c.embedding = vectors?.[i]; });
  const index = buildIndex(chunks);

  const questions = require("../eval/questions.json");
  const answerable = questions.filter(q => q.a);
  const queryVectors = await embed(questions.map(q => q.q), "query");
  const flat = s => s.replace(/\s+/g, " ");

  console.log(`${chunks.length} passages, ${answerable.length} answerable questions, model: ${vectors ? config.embeddingModel : "none"}\n`);
  console.log("method    language   hit@1   hit@5   MRR");
  for (const mode of vectors ? ["keyword", "vector", "hybrid"] : ["keyword"]) {
    for (const lang of ["english", "hindi", "hinglish", "all"]) {
      const set = answerable.filter(q => lang === "all" || q.lang === lang);
      let hit1 = 0, hit5 = 0, mrr = 0;
      for (const item of set) {
        const results = search(index, [item.q], queryVectors && [queryVectors[questions.indexOf(item)]],
          { mode, topK: 5, minSimilarity: 0 });
        const rank = results.findIndex(r => flat(r.chunk.text).includes(item.a)) + 1;
        if (rank === 1) hit1++;
        if (rank) { hit5++; mrr += 1 / rank; }
      }
      const pct = n => `${Math.round(100 * n / set.length)}%`.padEnd(8);
      console.log(`${mode.padEnd(10)}${lang.padEnd(11)}${pct(hit1)}${pct(hit5)}${(mrr / set.length).toFixed(2)}`);
    }
  }

  if (queryVectors) {
    const best = q => Math.max(...chunks.map(c => c.embedding.reduce((s, v, i) => s + v * queryVectors[questions.indexOf(q)][i], 0)));
    const range = list => `${Math.min(...list).toFixed(3)} to ${Math.max(...list).toFixed(3)}`;
    console.log(`\nBest similarity, answerable questions:   ${range(answerable.map(best))}`);
    console.log(`Best similarity, unanswerable questions: ${range(questions.filter(q => !q.a).map(best))}`);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
