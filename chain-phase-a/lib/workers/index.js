// Every worker exposes: { available(): bool, call(prompt): Promise<{text, usage}> }
// "available" just checks whether its API key is set - no network call.
const mistral = require("./mistral");
const openai = require("./openai");
const gemini = require("./gemini");
const anthropic = require("./anthropic");
const groq = require("./groq");
const openrouter = require("./openrouter");
const huggingface = require("./huggingface");
const cohere = require("./cohere");
const cerebras = require("./cerebras");
const cloudflare = require("./cloudflare");

const WORKERS = {
  mistral, chatgpt: openai, gemini, claude: anthropic,
  groq, openrouter, huggingface, cohere, cerebras, cloudflare,
};

function availableWorkers() {
  return Object.entries(WORKERS)
    .filter(([, w]) => w.available())
    .map(([name]) => name);
}

function getWorker(name) {
  const w = WORKERS[name];
  if (!w) throw new Error(`Unknown worker "${name}".`);
  return w;
}

module.exports = { WORKERS, availableWorkers, getWorker };
