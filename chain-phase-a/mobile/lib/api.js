// Complex multi-subtask requests can genuinely take 1-3 minutes (each
// subtask is its own LLM call), so this needs a generous explicit timeout -
// fetch has no built-in one, and the platform default can be much shorter.
const TIMEOUT_MS = 4 * 60 * 1000;

export async function getHistory(baseUrl, uid) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/history`, {
    headers: { "x-chain-uid": uid },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Couldn't load history.");
  return data.history || [];
}

export async function postOrchestrate(baseUrl, uid, rawInput) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/orchestrate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-chain-uid": uid },
      body: JSON.stringify({ rawInput }),
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Chain didn't respond in time - it may still be working. Try again shortly.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
