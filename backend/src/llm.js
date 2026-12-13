const Groq = require("groq-sdk");
const config = require("./config");

let client = null;
function groq() {
  if (!client) client = new Groq({ apiKey: config.groqApiKey, timeout: 30000, maxRetries: 1 });
  return client;
}

// gpt-oss models reason before answering; keep that short and out of the reply.
const reasoningOptions = model => (model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {});

const params = (model, messages, extra) => ({ model, messages, temperature: 0.1, ...reasoningOptions(model), ...extra });

async function complete(model, messages, extra = {}) {
  const response = await groq().chat.completions.create(params(model, messages, extra));
  return response.choices[0]?.message?.content || "";
}

async function* stream(model, messages, extra = {}) {
  const response = await groq().chat.completions.create(params(model, messages, { ...extra, stream: true }));
  for await (const part of response) {
    const text = part.choices[0]?.delta?.content;
    if (text) yield text;
  }
}

module.exports = { complete, stream };
