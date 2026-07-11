const { routeSingle } = require("./router");

const SPLIT_SYSTEM_PROMPT = `You break a task into independent subtasks that can be done in parallel by different workers, when doing so actually helps. If the task is genuinely one indivisible piece of work, return a single subtask that's just the whole task restated - don't force a split that wouldn't help.

You also write one shared brief that will be attached to every subtask, so that workers who never see each other's output still write in the same voice and toward the same target - this is what keeps split answers from reading like they were written by strangers.

Return ONLY a JSON object, no prose, no markdown fences:
{
  "sharedBrief": string,
  "subtasks": [{ "label": string, "instruction": string }, ...]
}

Rules for subtasks: 2-4 maximum. Each "instruction" must be fully self-contained - a worker doing only that subtask, with no other context, must be able to do it. Prefer fewer, substantial subtasks over many small ones.

Rules for sharedBrief: capture tone, audience, and format expectations in 1-3 sentences - whatever would make two different writers sound like they're part of the same piece. If the task has no real stylistic stakes (e.g. plain factual subtasks), sharedBrief can be a short neutral note like "Keep it factual and consistent in terminology across parts."`;

function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

// Simple tasks skip the split call entirely - no reason to spend a call
// deciding not to split something that obviously shouldn't be split.
async function splitTask(prompt, complexity) {
  if (complexity === "simple") {
    return { sharedBrief: "", subtasks: [{ label: "task", instruction: prompt }] };
  }

  const fallback = { sharedBrief: "", subtasks: [{ label: "task", instruction: prompt }] };
  const decomposePrompt = `${SPLIT_SYSTEM_PROMPT}\n\nTask:\n${prompt}`;

  // Reuse routeSingle's reactive fallback (decomposition itself is a cheap/
  // simple call) instead of calling one picked worker directly - a single
  // provider hiccup here used to fail the whole request instead of falling
  // back to the next available worker like every subtask call already does.
  let text;
  try {
    ({ text } = await routeSingle(decomposePrompt, "simple"));
  } catch {
    return fallback; // no worker available, or every worker failed - don't force a split
  }

  try {
    const parsed = JSON.parse(stripCodeFence(text));
    if (parsed && Array.isArray(parsed.subtasks) && parsed.subtasks.length > 0) {
      return {
        sharedBrief: typeof parsed.sharedBrief === "string" ? parsed.sharedBrief : "",
        subtasks: parsed.subtasks.slice(0, 4).filter((s) => s && s.instruction),
      };
    }
  } catch {
    // fall through to no-split fallback below
  }
  return fallback;
}

module.exports = { splitTask };
