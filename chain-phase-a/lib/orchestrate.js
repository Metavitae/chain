const { routeSingle } = require("./router");
const { splitTask } = require("./split");
const { aggregate } = require("./aggregate");
const budget = require("./budget");

// Full pipeline: split (if warranted) -> route each subtask to the best
// available worker -> run them -> aggregate into one answer.
// `complexity` should come from Phase A's extraction step (simple/complex/regulated).
async function orchestrate(prompt, complexity = "simple") {
  const { sharedBrief, subtasks } = await splitTask(prompt, complexity);

  // The shared brief gets appended to every subtask's instruction - this is
  // what keeps workers who never see each other's output writing toward the
  // same tone/audience/format, instead of each guessing independently.
  const briefSuffix = sharedBrief ? `\n\n(Shared brief for consistency with other parts of this task: ${sharedBrief})` : "";

  // Run subtasks concurrently instead of one at a time - they're
  // independent by construction (splitTask only splits when subtasks don't
  // depend on each other). `claimed` is shared across them so they spread
  // across providers instead of all racing for the same top affinity pick;
  // see pickProvider in router.js.
  const claimed = new Set();
  const subResults = await Promise.all(
    subtasks.map(async (subtask) => {
      const instructionWithBrief = subtask.instruction + briefSuffix;
      const result = await routeSingle(instructionWithBrief, complexity, claimed);
      return { label: subtask.label, provider: result.provider, result };
    })
  );

  const final = await aggregate(prompt, subResults, sharedBrief);

  return {
    finalAnswer: final.text,
    subtaskCount: subtasks.length,
    workersUsed: subResults.map((s) => s.provider),
    merged: final.mergeCall || false,
    sharedBrief,
    budgetSnapshot: budget.snapshot(),
  };
}

module.exports = { orchestrate };
