const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// Hourly liveness check for the two real outage modes so far (both caught
// by manual testing, not anything watching automatically - see Faro's
// 2026-07-10 worktrees/health-check advisory): the local server process
// dying, and the Telegram long-poll process dying. Runs against localhost
// only - there's no persistent public URL (WhatsApp's webhook is only
// reachable through a manually-started ngrok tunnel), so this checks
// Chain's own code path directly rather than the tunnel.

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

async function main() {
  const [server, whatsapp] = await Promise.all([checkServer(), checkWhatsAppWebhook()]);
  const telegram = checkTelegramProcess();

  const result = { timestamp: new Date().toISOString(), server, whatsapp, telegram };
  fs.mkdirSync(path.dirname(STATUS_PATH), { recursive: true });
  fs.writeFileSync(STATUS_PATH, JSON.stringify(result, null, 2));

  const line = [
    result.timestamp,
    `server=${server.ok ? "OK" : `FAIL(${server.detail})`}`,
    `whatsapp=${whatsapp.ok ? "OK" : `FAIL(${whatsapp.detail})`}`,
    `telegram=${telegram.ok ? "OK" : `FAIL(${telegram.detail})`}`,
  ].join(" ");
  fs.appendFileSync(LOG_PATH, line + "\n");

  if (!server.ok || !whatsapp.ok || !telegram.ok) {
    console.error(line);
    process.exitCode = 1;
  } else {
    console.log(line);
  }
}

main();
