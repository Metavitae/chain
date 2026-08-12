const { availableWorkers, getWorker } = require("./workers");
const budget = require("./budget");

// Tiered by ToS/compliance risk (per Faro's 2026-07-09 audit), not just
// speed/capability anymore:
//   1. openrouter, cloudflare - explicitly built/marketed for aggregator
//      and monetized use, no conflicting terms found. Default top pick.
//   2. claude, chatgpt, huggingface - not audited either way; kept in
//      their prior relative order, behind the cleared tier.
// (groq, gemini, cohere, mistral removed entirely 2026-07-12, not just
// deprioritized - each had a real, unresolved ToS conflict: Groq's terms
// prohibit reselling/sublicensing API access to third parties, which is
// exactly what Chain does over WhatsApp/Telegram; Gemini's free tier
// excludes commercial use and allows human review of prompts; Cohere's
// trial is "strictly non-commercial"; Mistral's is "evaluation, not
// production". deepseek removed earlier for a similar reason - its free
// tier was a one-time prepaid credit trial, not a permanent free tier;
// risk not worth carrying for a provider that wasn't even in use. cerebras
// removed 2026-08-12 for the same reason as deepseek - its "free tier" was
// confirmed to actually be a $5 trial expiring 30 days after being granted,
// not a permanent free tier, and the founder's standing policy (2026-08-12)
// is to drop any provider requiring payment at any point rather than pay
// for it or wait for it to fail unexpectedly.)
const AFFINITY = {
  regulated: ["openrouter", "cloudflare", "claude", "chatgpt", "huggingface"],
  complex: ["openrouter", "cloudflare", "claude", "chatgpt", "huggingface"],
  simple: ["openrouter", "cloudflare", "huggingface", "chatgpt", "claude"],
};

// Picks the best available provider for a single task: has a key, hasn't
// been marked exhausted today, and highest in the affinity order for this
// complexity. Falls back down the list if the top choice is exhausted.
//
// `claimed` is an optional set of providers already in flight for sibling
// subtasks in the same orchestrate() request - used to spread concurrent
// subtasks across providers instead of all racing for the same top pick.
// It's a soft preference: a claimed-but-idle provider still beats an
// exhausted one, and everything's available again if nothing else is left.
function pickProvider(complexity = "simple", exclude = [], claimed = new Set()) {
  const preferenceOrder = AFFINITY[complexity] || AFFINITY.simple;
  const available = new Set(availableWorkers());
  const excluded = new Set(exclude);

  for (const name of preferenceOrder) {
    if (available.has(name) && !excluded.has(name) && !claimed.has(name) && !budget.isExhausted(name)) return name;
  }
  // Nothing unclaimed and unexhausted - allow claimed (a sibling subtask
  // using it right now doesn't mean it's broken), still avoid exhausted.
  for (const name of preferenceOrder) {
    if (available.has(name) && !excluded.has(name) && !budget.isExhausted(name)) return name;
  }
  // Everything's either excluded or marked exhausted - try again ignoring
  // exhaustion, since "exhausted" resets daily and a slow/retried answer
  // beats no answer at all.
  for (const name of preferenceOrder) {
    if (available.has(name) && !excluded.has(name)) return name;
  }
  return null;
}

function isQuotaError(err) {
  return /\b(429|rate.?limit|quota|insufficient.?balance)\b/i.test(err.message || "");
}

// A prompt that's too big for one provider's context window isn't a
// reason to give up - a different provider may simply have more room.
// Treated the same as a quota error: mark it exhausted today and move on.
function isContextLengthError(err) {
  return /\b(context.?length|context_length_exceeded|maximum context|reduce the length|too many tokens|token limit)\b/i.test(
    err.message || ""
  );
}

// A stale/wrong model name (provider retired or renamed a model) isn't
// going to fix itself mid-day either - mark it exhausted like the other
// "not worth retrying today" signals instead of re-discovering the same
// 404 on every future request.
function isModelNotFoundError(err) {
  const msg = err.message || "";
  return /\b404\b/.test(msg) || /model_not_found/i.test(msg) || /model\b.{0,40}\b(does not exist|not found)/i.test(msg);
}

// Reactive fallback: try the picked provider; any failure - quota, bad
// request, network error, whatever - falls back to the next provider in
// the affinity list instead of killing the whole request. Quota errors
// additionally mark the provider exhausted for today so later calls skip
// straight past it instead of re-discovering the same failure.
// `seedExclude` lets a caller rule out providers up front without marking
// them exhausted in budget.js (which is shared with Phase B orchestration) -
// e.g. extract.js excluding a provider whose reply didn't parse as JSON,
// which says nothing about whether it's fit for Phase B's free-text answers.
async function routeSingle(prompt, complexity = "simple", claimed = new Set(), seedExclude = []) {
  const tried = [...seedExclude];
  let lastErr = null;
  while (true) {
    const provider = pickProvider(complexity, tried, claimed);
    if (!provider) {
      throw lastErr || new Error("No AI worker is available - add at least one API key to .env.");
    }
    tried.push(provider);
    claimed.add(provider);
    const worker = getWorker(provider);
    try {
      const result = await worker.call(prompt);
      budget.recordCall(provider);
      return { provider, ...result };
    } catch (err) {
      lastErr = err;
      if (isQuotaError(err) || isContextLengthError(err) || isModelNotFoundError(err)) budget.recordExhausted(provider);
      continue; // try the next provider, regardless of error type
    } finally {
      claimed.delete(provider); // no longer in flight, win or lose
    }
  }
}

module.exports = { pickProvider, routeSingle };
