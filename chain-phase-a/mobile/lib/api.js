// Complex multi-subtask requests can genuinely take 1-3 minutes (each
// subtask is its own LLM call), so this needs a generous explicit timeout -
// fetch has no built-in one, and the platform default can be much shorter.
const TIMEOUT_MS = 4 * 60 * 1000;

// Reads the response as text first rather than calling res.json() directly,
// so a non-JSON body (an ngrok error page, a proxy timeout, a crashed
// server's plain-text stack trace) surfaces its actual content instead of
// a bare "Unexpected character" SyntaxError that gives no clue what happened.
async function parseJsonResponse(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    const snippet = text.trim().slice(0, 200) || "(empty response)";
    throw new Error(`Server didn't return valid JSON (HTTP ${res.status}): ${snippet}`);
  }
}

export async function getHistory(baseUrl, uid) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/history`, {
    headers: { "x-chain-uid": uid },
  });
  const data = await parseJsonResponse(res);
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
    const data = await parseJsonResponse(res);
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
