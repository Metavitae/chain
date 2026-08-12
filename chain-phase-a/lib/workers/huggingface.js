// HuggingFace's free Inference API. Model availability on the free router
// shifts over time - verify the default below still serves at
// huggingface.co/docs/inference-providers before relying on it long-term.
function available() {
  return Boolean(process.env.HUGGINGFACE_API_KEY);
}

async function call(promptOrMessages) {
  const model = process.env.HUGGINGFACE_WORKER_MODEL || "meta-llama/Llama-3.3-70B-Instruct";
  const messages = typeof promptOrMessages === "string" ? [{ role: "user", content: promptOrMessages }] : promptOrMessages;
  const res = await fetch(`https://router.huggingface.co/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`HuggingFace worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  return { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage || null };
}

module.exports = { available, call };
