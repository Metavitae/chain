function available() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function call(prompt) {
  const model = process.env.ANTHROPIC_WORKER_MODEL || "claude-haiku-4-5-20251001";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model, max_tokens: 1024, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error(`Claude worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  const text = data.content?.filter((b) => b.type === "text").map((b) => b.text).join("") ?? "";
  return { text, usage: data.usage || null };
}

module.exports = { available, call };
