const dns = require("dns").promises;
const net = require("net");

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const TIMEOUT_MS = 10_000;

// Cloud metadata endpoint (AWS/GCP/Azure all use this address) plus the
// standard private/reserved ranges - a user-supplied URL is untrusted input,
// and without this check Chain becomes an SSRF proxy for anyone who messages
// it a URL pointed at internal infrastructure. Checked on the original host
// AND on every redirect hop, since a malicious page can 302 to an internal
// address just as easily as a user can paste one directly.
function isBlockedIp(ip) {
  if (net.isIP(ip) === 6) {
    const lower = ip.toLowerCase();
    return lower === "::1" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd");
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return true; // malformed - fail closed
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // link-local, incl. 169.254.169.254 cloud metadata
  if (a === 0) return true;
  return false;
}

async function assertHostIsSafe(hostname) {
  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch (err) {
    throw new Error(`Could not resolve host: ${hostname}`);
  }
  for (const { address } of addresses) {
    if (isBlockedIp(address)) {
      throw new Error(`Refusing to fetch ${hostname} - resolves to a private/reserved address`);
    }
  }
}

// Fetches a URL safely for the audit tool: public HTML pages only. Follows
// redirects manually (rather than letting fetch() auto-follow) so the SSRF
// check re-runs on every hop and the redirect count is actually capped.
async function fetchUrl(rawUrl) {
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let parsed;
    try {
      parsed = new URL(current);
    } catch {
      throw new Error(`Not a valid URL: ${current}`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported URL scheme: ${parsed.protocol}`);
    }
    await assertHostIsSafe(parsed.hostname);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(parsed.toString(), { redirect: "manual", signal: controller.signal });
    } catch (err) {
      if (err.name === "AbortError") throw new Error(`Timed out fetching ${current}`);
      throw new Error(`Failed to fetch ${current}: ${err.message}`);
    } finally {
      clearTimeout(timeout);
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) throw new Error(`Redirect with no Location header from ${current}`);
      current = new URL(location, parsed).toString();
      continue;
    }

    const contentType = res.headers.get("content-type") || "";
    if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error(`Not an HTML page (content-type: ${contentType})`);
    }

    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_BYTES) {
      throw new Error(`Page too large (${contentLength} bytes, max ${MAX_BYTES})`);
    }

    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_BYTES) {
        reader.cancel();
        throw new Error(`Page too large (exceeded ${MAX_BYTES} bytes while streaming)`);
      }
      chunks.push(value);
    }
    const html = Buffer.concat(chunks).toString("utf-8");

    return { finalUrl: parsed.toString(), status: res.status, html, fetchedAt: new Date().toISOString() };
  }

  throw new Error(`Too many redirects (max ${MAX_REDIRECTS}) fetching ${rawUrl}`);
}

module.exports = { fetchUrl };
