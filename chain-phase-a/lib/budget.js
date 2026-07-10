// Tracks how many calls each provider has taken today - for visibility
// (the Telegram /status command, the web status endpoint), not as a
// pre-emptive gate. Chain doesn't actually know each provider's real
// free-tier ceiling (those change, and the founder never specified numbers),
// so it doesn't pretend to by inventing limits. Instead: try a provider,
// and if it says no (rate-limited / out of quota), the router catches that
// and moves to the next one. See router.js's reactive fallback.
const fs = require("fs");
const path = require("path");

const BUDGET_PATH = path.join(__dirname, "..", "data", "budget.json");

function today() {
  return new Date().toISOString().slice(0, 10);
}

function load() {
  try {
    return JSON.parse(fs.readFileSync(BUDGET_PATH, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(BUDGET_PATH), { recursive: true });
  fs.writeFileSync(BUDGET_PATH, JSON.stringify(data, null, 2));
}

function recordCall(provider) {
  const data = load();
  const day = today();
  data[day] = data[day] || {};
  data[day][provider] = (data[day][provider] || 0) + 1;
  save(data);
}

// A provider is marked "exhausted" only after it actually tells us so
// (a rate-limit/quota error), not against a guessed ceiling. This resets
// naturally each day since it's keyed by date.
function recordExhausted(provider) {
  const data = load();
  const day = today();
  data[day] = data[day] || {};
  data[day].exhausted = data[day].exhausted || {};
  data[day].exhausted[provider] = true;
  save(data);
}

function isExhausted(provider) {
  const data = load();
  return Boolean(data[today()]?.exhausted?.[provider]);
}

function usedToday(provider) {
  const data = load();
  return data[today()]?.[provider] || 0;
}

function snapshot() {
  const data = load();
  const day = today();
  const dayData = data[day] || {};
  const exhausted = dayData.exhausted || {};
  // Union of both keysets - a provider that's exhausted but never had a
  // successful call (e.g. rate-limited on its very first attempt today)
  // otherwise has no top-level counter entry and silently disappears here.
  const providers = new Set([...Object.keys(dayData).filter((k) => k !== "exhausted"), ...Object.keys(exhausted)]);
  return Object.fromEntries(
    [...providers].map((p) => [p, { used: dayData[p] || 0, exhausted: Boolean(exhausted[p]) }])
  );
}

module.exports = { recordCall, recordExhausted, isExhausted, usedToday, snapshot };
