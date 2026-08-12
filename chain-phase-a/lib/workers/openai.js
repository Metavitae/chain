function available() {
  return Boolean(process.env.OPENAI_API_KEY);
}

async function call(promptOrMessages) {
  const model = process.env.OPENAI_WORKER_MODEL || "gpt-4o-mini";
  const messages = typeof promptOrMessages === "string" ? [{ role: "user", content: promptOrMessages }] : promptOrMessages;
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`OpenAI worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  return { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage || null };
}

module.exports = { available, call };
