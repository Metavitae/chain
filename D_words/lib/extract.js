const { callExtractionModel } = require("./provider");

const SYSTEM_PROMPT = `You turn a person's rough, plain-language description of a task into structured data. You do NOT write the final prompt — another step does that deterministically. Your only job is extraction and judgment calls about complexity and clarifying questions.

Return ONLY a JSON object, no prose, no markdown fences, with exactly these keys:

{
  "task": string,               // the actual thing they want done, stated plainly
  "constraints": string[],      // rules the output must follow. Omit anything that wouldn't change the output if dropped.
  "format": string,             // what shape the output should take (length, structure, medium). Empty string if genuinely unstated and not inferable.
  "context": string,            // background the model needs to do this well. Empty string if none.
  "success_criteria": string[], // how they (or their audience) will judge whether it worked
  "domain": string,             // their industry/business type if mentioned or clearly implied, else ""
  "location": string,           // their stated location if mentioned, else ""
  "complexity": "simple" | "complex" | "regulated",
  "clarifying_questions": string[]
}

Rules for complexity: default to "simple". Only use "complex" for genuine multi-step planning tasks, and "regulated" when the task touches finance, legal, or medical topics where getting it wrong has real consequences.

Rules for clarifying_questions: apply a cut test — only include a question if the answer would actually change the assembled prompt. Default to at most 3 questions for "simple" tasks. You may ask more only for "complex" or "regulated" tasks, and only as many as are genuinely load-bearing — never pad to hit a number, never ask a fixed set of boilerplate questions.

Rules for constraints/context/success_criteria: apply the same cut test. Drop generic filler ("make it good", "be professional") unless the user's own words made it specific. Fewer, sharper items beat a padded list.`;

function buildMessages(rawInput) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: rawInput },
  ];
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

async function extract(rawInput) {
  if (!rawInput || !rawInput.trim()) {
    throw new Error("Nothing to work with yet — describe the task first.");
  }

  const reply = await callExtractionModel(buildMessages(rawInput));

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
