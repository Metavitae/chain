const TARGET_MODELS = ["chatgpt", "gemini", "claude", "deepseek", "mistral"];

function isTrivial(item) {
  const t = item.trim().toLowerCase();
  if (!t) return true;
  const filler = ["make it good", "be professional", "make it nice", "good quality", "make it great"];
  return filler.includes(t);
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item.trim());
  }
  return out;
}

// The cut test: merge clarifying-question answers into the fields, then drop
// anything - original or answer-derived - that wouldn't change the output.
function cutTest(fields, answers = {}) {
  const qaLines = [];
  const extraConstraints = [];

  for (const question of fields.clarifying_questions || []) {
    const answer = (answers[question] || "").trim();
    if (!answer) continue; // unanswered = cut, not blocking
    if (/\b(constraint|must|require|budget|deadline|only|never|always)\b/i.test(question)) {
      extraConstraints.push(answer);
    } else {
      qaLines.push(`- ${question}: ${answer}`);
    }
  }

  const constraints = dedupe([...(fields.constraints || []), ...extraConstraints]).filter((c) => !isTrivial(c));
  const successCriteria = dedupe(fields.success_criteria || []).filter((c) => !isTrivial(c));
  const baseContext = (fields.context || "").trim();
  const context = [baseContext, dedupe(qaLines).join("\n")].filter(Boolean).join("\n\n");

  return {
    task: (fields.task || "").trim(),
    constraints,
    format: (fields.format || "").trim(),
    context: context.trim(),
    success_criteria: successCriteria,
    domain: (fields.domain || "").trim(),
    location: (fields.location || "").trim(),
  };
}

function bulletList(items) {
  return items.map((item) => `- ${item}`).join("\n");
}

function buildPrompt(cutFields, targetModel) {
  const model = TARGET_MODELS.includes(targetModel) ? targetModel : "chatgpt";
  const { task, constraints, format, context, success_criteria: successCriteria } = cutFields;

  if (model === "claude") {
    const parts = [`<task>\n${task}\n</task>`];
    if (context) parts.push(`<context>\n${context}\n</context>`);
    if (constraints.length) parts.push(`<constraints>\n${bulletList(constraints)}\n</constraints>`);
    if (format) parts.push(`<format>\n${format}\n</format>`);
    if (successCriteria.length) parts.push(`<success_criteria>\n${bulletList(successCriteria)}\n</success_criteria>`);
    return parts.join("\n\n");
  }

  const parts = [`## Task\n${task}`];
  if (context) parts.push(`## Context\n${context}`);
  if (constraints.length) parts.push(`## Constraints\n${bulletList(constraints)}`);
  if (format) parts.push(`## Format\n${format}`);
  if (successCriteria.length) parts.push(`## Success criteria\n${bulletList(successCriteria)}`);
  return parts.join("\n\n");
}

// Deterministic, no second model call. Cycles through a few honest framings
// of the same underlying structure so repeated clicks don't repeat verbatim.
const EXPLAIN_VARIANTS = [
  (f) => {
    const sections = [`Here's why your prompt looks the way it does.`, `Task: ${f.task}`];
    if (f.context) sections.push(`Context:\n${f.context}`);
    if (f.constraints.length) sections.push(`Constraints:\n${bulletList(f.constraints)}`);
    if (f.format) sections.push(`Format: ${f.format}`);
    if (f.success_criteria.length) sections.push(`Success criteria:\n${bulletList(f.success_criteria)}`);
    return sections.join("\n\n");
  },
  (f) => {
    const sections = [`Think of it this way - what would break if a piece were missing?`];
    if (f.constraints.length) sections.push(`Drop the constraints and you'd likely get a technically fine answer that still misses what you actually needed.\n${bulletList(f.constraints)}`);
    if (f.context) sections.push(`Drop the context and the model is guessing at things you already told it.\nContext:\n${f.context}`);
    if (f.format) sections.push(`Drop the format and you'd have to reshape the answer yourself afterward.\nFormat: ${f.format}`);
    sections.push(`Everything else - the stuff that wouldn't have changed any of that - got cut before it ever made it into the prompt.`);
    return sections.join("\n\n");
  },
  (f) => {
    const sections = [`Short version:`, `You asked for "${f.task}"${f.format ? `, as ${f.format.toLowerCase()}` : ""}.`];
    if (f.constraints.length) sections.push(`It has to respect:\n${bulletList(f.constraints)}`);
    if (f.success_criteria.length) sections.push(`It's good when:\n${bulletList(f.success_criteria)}`);
    sections.push(`Nothing else made the cut because nothing else would've changed the answer.`);
    return sections.join("\n\n");
  },
];

function explainDifferently(cutFields, variantIndex = 0) {
  const variant = EXPLAIN_VARIANTS[variantIndex % EXPLAIN_VARIANTS.length];
  return variant(cutFields);
}

// --- Phase B hook (not wired yet) ---
// Once the orchestrator exists, a finished prompt needs to become a routable
// task: which AI worker(s) it goes to, and what "done" means for reassembly.
// Left as a documented stub so Phase B has a clear, deliberate seam to attach
// to, rather than bolting routing logic onto assembly later.
function toRoutableTask(cutFields, targetModel) {
  return {
    prompt: buildPrompt(cutFields, targetModel),
    targetModel: TARGET_MODELS.includes(targetModel) ? targetModel : "chatgpt",
    domain: cutFields.domain || "",
    // Phase B fills these in: assignedWorker, creditBudget, priority, etc.
  };
}

module.exports = { TARGET_MODELS, cutTest, buildPrompt, explainDifferently, toRoutableTask };
