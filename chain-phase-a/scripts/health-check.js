const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// Hourly liveness check for the real outage modes so far (caught by manual
// testing, not anything watching automatically - see Faro's 2026-07-10
// worktrees/health-check advisory): the local server process dying, the
// Telegram long-poll process dying, and (added 2026-07-12, per a second
// Faro flag) the ngrok tunnel itself dropping. The first three checks run
// against localhost - Chain's own code path. The ngrok check is
// deliberately separate and distinct in the log/status output: WhatsApp's
// webhook has no path to Chain except through a manually-started ngrok
// tunnel, and a dead tunnel looks identical to "everything's fine" from
// localhost's point of view - the server keeps answering, it just isn't
// reachable from the outside anymore. Logging it under its own key means a
// future on-call read of the log can tell "Chain's code broke" apart from
// "the tunnel dropped, Chain's code is fine" at a glance.

const PORT = process.env.PORT || 3000;
const BASE = `http://localhost:${PORT}`;
const LOG_PATH = path.join(__dirname, "..", "data", "health-check.log");
const STATUS_PATH = path.join(__dirname, "..", "data", "health-check-status.json");

async function checkServer() {
  try {
    const res = await fetch(`${BASE}/api/status`, { signal: AbortSignal.timeout(5000) });
    return { ok: res.ok, detail: res.ok ? null : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err.message };
  }
}

async function checkWhatsAppWebhook() {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token) return { ok: false, detail: "WHATSAPP_VERIFY_TOKEN not set - can't exercise the verification path" };
  const challenge = "chain-health-check";
  try {
    const res = await fetch(
      `${BASE}/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=${challenge}`,
      { signal: AbortSignal.timeout(5000) }
    );
    const body = await res.text();
    return { ok: res.ok && body === challenge, detail: res.ok ? null : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err.message };
  }
}

// telegram-bot.js long-polls Telegram's own servers - there's no local port
// to hit, so "is it alive" means "is the process actually running."
function checkTelegramProcess() {
  try {
    const pids = execSync("pgrep -f '[t]elegram-bot.js'").toString().trim();
    return { ok: pids.length > 0, detail: pids.length > 0 ? null : "no process found" };
  } catch {
    return { ok: false, detail: "no process found" };
  }
}

// Two-step check, deliberately not just "is ngrok's local API up": ngrok's
// agent process can keep answering 127.0.0.1:4040 while the tunnel it's
// supposed to be forwarding is dead (expired session, network partition,
// etc.), so step 1 alone isn't proof WhatsApp could actually reach Chain
// right now. Step 2 round-trips through the actual public URL to confirm
// real end-to-end forwarding, not just that the local agent is alive.
async function checkNgrokTunnel() {
  let publicUrl;
  try {
    const res = await fetch("http://127.0.0.1:4040/api/tunnels", { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { ok: false, detail: `ngrok local API returned HTTP ${res.status}` };
    const data = await res.json();
    const httpsTunnel = (data.tunnels || []).find((t) => t.proto === "https");
    if (!httpsTunnel) return { ok: false, detail: "ngrok agent is up but has no https tunnel open" };
    publicUrl = httpsTunnel.public_url;
  } catch (err) {
    return { ok: false, detail: `ngrok agent not reachable locally - ${err.message}` };
  }

  try {
    const res = await fetch(`${publicUrl}/api/status`, { signal: AbortSignal.timeout(8000) });
    return { ok: res.ok, detail: res.ok ? null : `public URL returned HTTP ${res.status}`, publicUrl };
  } catch (err) {
    return { ok: false, detail: `public URL unreachable - ${err.message}`, publicUrl };
  }
}

async function main() {
  const [server, whatsapp, ngrokTunnel] = await Promise.all([checkServer(), checkWhatsAppWebhook(), checkNgrokTunnel()]);
  const telegram = checkTelegramProcess();

  const result = { timestamp: new Date().toISOString(), server, whatsapp, ngrokTunnel, telegram };
  fs.mkdirSync(path.dirname(STATUS_PATH), { recursive: true });
  fs.writeFileSync(STATUS_PATH, JSON.stringify(result, null, 2));

  const line = [
    result.timestamp,
    `server=${server.ok ? "OK" : `FAIL(${server.detail})`}`,
    `whatsapp=${whatsapp.ok ? "OK" : `FAIL(${whatsapp.detail})`}`,
    `ngrokTunnel=${ngrokTunnel.ok ? "OK" : `FAIL(${ngrokTunnel.detail})`}`,
    `telegram=${telegram.ok ? "OK" : `FAIL(${telegram.detail})`}`,
  ].join(" ");
  fs.appendFileSync(LOG_PATH, line + "\n");

  if (!server.ok || !whatsapp.ok || !ngrokTunnel.ok || !telegram.ok) {
    console.error(line);
    process.exitCode = 1;
  } else {
    console.log(line);
  }
}

main();
