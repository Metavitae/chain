// Every worker exposes: { available(): bool, call(prompt): Promise<{text, usage}> }
// "available" just checks whether its API key is set - no network call.
// (mistral, gemini, groq, cohere removed 2026-07-12 - each carries an
// explicit ToS conflict with Chain's use case per Faro's audit: see
// router.js's AFFINITY comment for the per-provider reasons.)
const openai = require("./openai");
const anthropic = require("./anthropic");
const openrouter = require("./openrouter");
const huggingface = require("./huggingface");
const cerebras = require("./cerebras");
const cloudflare = require("./cloudflare");

const WORKERS = {
  chatgpt: openai, claude: anthropic,
  openrouter, huggingface, cerebras, cloudflare,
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
