// Cloudflare Workers AI - deliberately uses the native /ai/run/ endpoint
// rather than Cloudflare's newer OpenAI-compatible shim, since the native
// endpoint's request/response shape is fully documented and confirmed
// (unlike the compat shim's exact response format at time of writing).
// Docs: https://developers.cloudflare.com/workers-ai/get-started/rest-api/
function available() {
  return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
}

async function call(prompt) {
  const model = process.env.CLOUDFLARE_WORKER_MODEL || "@cf/meta/llama-3.1-8b-instruct";
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
    },
    body: JSON.stringify({ messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) {
    throw new Error(`Cloudflare worker returned ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const data = await res.json();
  if (!data.success) {
    throw new Error(`Cloudflare worker error: ${JSON.stringify(data.errors || data)}`);
  }
  return { text: data.result?.response ?? "", usage: data.result?.usage || null };
}

module.exports = { available, call };
