function available() {
  return Boolean(process.env.MISTRAL_API_KEY);
}

async function call(prompt) {
  const model = process.env.MISTRAL_WORKER_MODEL || "mistral-small-latest";
  const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.MISTRAL_API_KEY}`,
    },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`Mistral worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  return { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage || null };
}

module.exports = { available, call };
