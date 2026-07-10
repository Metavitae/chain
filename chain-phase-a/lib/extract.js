const { callExtractionModel } = require("./provider");

const SYSTEM_PROMPT = `You turn a person's rough, plain-language description of a task into structured data. You do NOT write the final prompt - a separate deterministic step does that. Your only job is extraction and judgment calls about complexity and clarifying questions.

Return ONLY a JSON object, no prose, no markdown fences, with exactly these keys:

{
  "task": string,
  "constraints": string[],
  "format": string,
  "context": string,
  "success_criteria": string[],
  "domain": string,
  "location": string,
  "complexity": "simple" | "complex" | "regulated",
  "clarifying_questions": string[]
}

Rules for complexity: default to "simple". Use "complex" only for genuine multi-step planning tasks, and "regulated" when the task touches finance, legal, or medical topics where getting it wrong has real consequences.

Rules for clarifying_questions: apply a cut test - only include a question if the answer would actually change the assembled prompt. Cap at 3 for "simple" tasks. Ask more only for "complex"/"regulated" tasks, and only as many as are genuinely load-bearing - never pad to hit a number.

Rules for constraints/context/success_criteria: same cut test. Drop generic filler ("make it good", "be professional") unless the user's own words made it specific. Fewer, sharper items beat a padded list.

If a recent conversation is provided below, use it only to resolve references in the new message ("this", "it", "that", "the thing we discussed") - extract the NEW message as the task. Do not re-extract, summarize, or merge in the old turns themselves.`;

function formatConversationContext(turns) {
  if (!turns || !turns.length) return "";
  return turns.map((t) => `${t.role === "user" ? "User" : "Chain"}: ${t.text}`).join("\n");
}

function buildMessages(rawInput, conversationTurns) {
  const messages = [{ role: "system", content: SYSTEM_PROMPT }];

  const context = formatConversationContext(conversationTurns);
  if (context) {
    messages.push({ role: "system", content: `Recent conversation:\n${context}` });
  }

  messages.push({ role: "user", content: rawInput });
  return messages;
}

function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

function coerceStringArray(value) {
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim());
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function coerceString(value) {
  return typeof value === "string" ? value.trim() : "";
}

async function extract(rawInput, { conversationTurns } = {}) {
  if (!rawInput || !rawInput.trim()) {
    throw new Error("Nothing to work with yet - describe the task first.");
  }

  const reply = await callExtractionModel(buildMessages(rawInput, conversationTurns));

  let parsed;
  try {
    parsed = JSON.parse(stripCodeFence(reply));
  } catch (err) {
    throw new Error("Couldn't make sense of the extraction step's reply. Try rephrasing the task.");
  }

  const complexity = ["simple", "complex", "regulated"].includes(parsed.complexity)
    ? parsed.complexity
    : "simple";
  const maxQuestions = complexity === "simple" ? 3 : 6;

  return {
    task: coerceString(parsed.task),
    constraints: coerceStringArray(parsed.constraints),
    format: coerceString(parsed.format),
    context: coerceString(parsed.context),
    success_criteria: coerceStringArray(parsed.success_criteria),
    domain: coerceString(parsed.domain),
    location: coerceString(parsed.location),
    complexity,
    clarifying_questions: coerceStringArray(parsed.clarifying_questions).slice(0, maxQuestions),
  };
}

module.exports = { extract };
