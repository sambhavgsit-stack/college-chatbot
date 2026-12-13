const { dot } = require("./rag/retriever");

const normalise = q => q.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();

// Groups repeats: identical wording, or (with embeddings) very similar meaning.
function groupQuestions(questions, threshold = 0.93) {
  const groups = [];
  const byText = new Map();
  for (const q of questions) {
    const key = normalise(q.question);
    let group = byText.get(key);
    if (!group && q.embedding?.length) {
      group = groups.find(g => g.embedding?.length === q.embedding.length && dot(g.embedding, q.embedding) >= threshold);
    }
    if (!group) {
      group = { question: q.question, count: 0, unanswered: 0, lastAsked: q.askedAt, embedding: q.embedding };
      groups.push(group);
    }
    byText.set(key, group);
    group.count++;
    if (!q.answered) group.unanswered++;
    if (q.askedAt > group.lastAsked) group.lastAsked = q.askedAt;
  }
  return groups.map(({ embedding, ...rest }) => rest);
}

function summarise(questions) {
  const groups = groupQuestions(questions);
  const languages = {};
  for (const q of questions) if (q.language) languages[q.language] = (languages[q.language] || 0) + 1;
  const repeated = groups.filter(g => g.count >= 2).sort((a, b) => b.count - a.count).slice(0, 20);
  const timed = questions.filter(q => q.latencyMs);
  return {
    totalQuestions: questions.length,
    uniqueQuestions: repeated.length,
    topQuestions: repeated,
    unansweredCount: questions.filter(q => q.answered === false).length,
    unanswered: groups.filter(g => g.unanswered).sort((a, b) => b.unanswered - a.unanswered || b.lastAsked - a.lastAsked).slice(0, 20),
    languages,
    helpful: questions.filter(q => q.feedback === 1).length,
    unhelpful: questions.filter(q => q.feedback === -1).length,
    averageLatencyMs: timed.length ? Math.round(timed.reduce((n, q) => n + q.latencyMs, 0) / timed.length) : null,
  };
}

module.exports = { summarise, groupQuestions };
