function available() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function call(promptOrMessages) {
  const model = process.env.ANTHROPIC_WORKER_MODEL || "claude-haiku-4-5-20251001";
  const raw = typeof promptOrMessages === "string" ? [{ role: "user", content: promptOrMessages }] : promptOrMessages;
  // Claude's API takes the system prompt as a top-level field, not a message role.
  const system = raw.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const messages = raw.filter((m) => m.role !== "system");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model, max_tokens: 1024, ...(system && { system }), messages }),
  });
  if (!res.ok) throw new Error(`Claude worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  const text = data.content?.filter((b) => b.type === "text").map((b) => b.text).join("") ?? "";
  return { text, usage: data.usage || null };
}

module.exports = { available, call };
