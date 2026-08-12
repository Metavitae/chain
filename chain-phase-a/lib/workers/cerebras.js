function available() {
  return Boolean(process.env.CEREBRAS_API_KEY);
}

async function call(promptOrMessages) {
  const model = process.env.CEREBRAS_WORKER_MODEL || "gpt-oss-120b";
  const messages = typeof promptOrMessages === "string" ? [{ role: "user", content: promptOrMessages }] : promptOrMessages;
  const res = await fetch("https://api.cerebras.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.CEREBRAS_API_KEY}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`Cerebras worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  return { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage || null };
}

module.exports = { available, call };
