function available() {
  return Boolean(process.env.COHERE_API_KEY);
}

async function call(prompt) {
  const model = process.env.COHERE_WORKER_MODEL || "command-r7b-12-2024";
  const res = await fetch("https://api.cohere.com/v2/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.COHERE_API_KEY}`,
    },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error(`Cohere worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  const text = data.message?.content?.map((c) => c.text).join("") ?? "";
  return { text, usage: data.usage || null };
}

module.exports = { available, call };
