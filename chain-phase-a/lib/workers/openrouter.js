// OpenRouter is a gateway - one key reaches many models, several genuinely
// free (no cost, rate-limited rather than billed). The specific free model
// slug changes over time; verify current free models at openrouter.ai/models
// (filter by "free") before relying on the default below.
function available() {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

async function call(promptOrMessages) {
  const model = process.env.OPENROUTER_WORKER_MODEL || "nvidia/nemotron-3-super-120b-a12b:free";
  const messages = typeof promptOrMessages === "string" ? [{ role: "user", content: promptOrMessages }] : promptOrMessages;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`OpenRouter worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  return { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage || null };
}

module.exports = { available, call };
