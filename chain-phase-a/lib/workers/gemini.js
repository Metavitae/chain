function available() {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function call(prompt) {
  const model = process.env.GEMINI_WORKER_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  if (!res.ok) throw new Error(`Gemini worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  return { text, usage: data.usageMetadata || null };
}

module.exports = { available, call };
