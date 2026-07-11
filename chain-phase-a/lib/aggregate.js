const { routeSingle } = require("./router");

// One subtask: nothing to merge, return it as-is - no wasted call.
// Multiple subtasks: one model call does a real coherence pass - not just
// stitching text together, but actively checking for contradictions, tone
// mismatches, and gaps between pieces that were written in isolation.
async function aggregate(originalTask, subResults, sharedBrief = "") {
  if (subResults.length === 1) {
    return { text: subResults[0].result.text, mergeCall: false };
  }

  const parts = subResults.map((s) => `### ${s.label} (done by ${s.provider})\n${s.result.text}`).join("\n\n");
  const briefLine = sharedBrief ? `\n\nShared brief all parts were meant to follow: ${sharedBrief}` : "";
  const mergePrompt = `Original task:\n${originalTask}${briefLine}\n\nThe task was split into parts, each done separately by a different AI, with no visibility into each other's output:\n\n${parts}\n\nCombine these into a single coherent response to the original task. Specifically check for and fix:
- Contradictions between parts (if two parts disagree, resolve it - don't just present both)
- Tone or voice mismatches (unify into one consistent voice)
- Gaps or awkward seams where the parts don't connect smoothly
- Repetition across parts

Don't mention that it was split or list the parts separately - the reader should see one answer that reads like it was written by one person in one sitting.`;

  // Reuse routeSingle's reactive fallback instead of calling one picked
  // worker directly - a single provider hiccup here used to fail the whole
  // request (after every subtask had already succeeded) instead of trying
  // the next available worker for the merge pass.
  try {
    const { text, provider } = await routeSingle(mergePrompt, "simple");
    return { text, mergeCall: true, mergedBy: provider };
  } catch {
    // No worker available, or every worker failed for the merge pass -
    // fall back to a labeled concatenation rather than failing, since a
    // rough combined answer beats none.
    const text = subResults.map((s) => `## ${s.label}\n${s.result.text}`).join("\n\n");
    return { text, mergeCall: false, fallback: true };
  }
}

module.exports = { aggregate };
