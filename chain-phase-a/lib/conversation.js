// Short-lived per-sender conversational memory for WhatsApp/Telegram/mobile,
// separate from store.js's history (which is display/preference memory the
// mobile user opted into by using the app). This is context memory about
// people who texted a phone number - shorter retention, more automatic.
// See conversation-memory-design.md for the full design and the reasoning
// behind the numbers below.
const fs = require("fs");
const path = require("path");

const CONVERSATIONS_PATH = path.join(__dirname, "..", "data", "conversations.json");

// Stored turns per conversation - higher than any single request's injected
// window, so the window can be tuned later without a storage migration.
const STORAGE_CAP = 12;

// A conversation whose last activity is older than this is treated as
// stale and dropped outright, not just excluded from context injection -
// keeps the file from growing forever with content no longer eligible for
// use anyway.
const PURGE_AFTER_MINUTES = 60 * 24 * 2; // 48h

function load() {
  try {
    return JSON.parse(fs.readFileSync(CONVERSATIONS_PATH, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(CONVERSATIONS_PATH), { recursive: true });
  fs.writeFileSync(CONVERSATIONS_PATH, JSON.stringify(data, null, 2));
}

function minutesSince(isoString) {
  return (Date.now() - new Date(isoString).getTime()) / 60000;
}

// Lazy purge on every load, mirroring budget.js's date-keyed reset - no
// cron job needed. Runs before both reads and writes so the file never
// carries dead conversations forward.
function purgeStale(data) {
  let changed = false;
  for (const id of Object.keys(data)) {
    if (minutesSince(data[id].updatedAt) > PURGE_AFTER_MINUTES) {
      delete data[id];
      changed = true;
    }
  }
  return changed;
}

// Returns [] (not stale data) if the conversation has gone quiet for longer
// than maxAgeMinutes - a message sent well after a gap should read as a
// fresh conversation, not a continuation of a thread the sender has likely
// forgotten about.
function getRecentTurns(conversationId, { maxTurns = 8, maxAgeMinutes = 30 } = {}) {
  const data = load();
  if (purgeStale(data)) save(data);

  const conversation = data[conversationId];
  if (!conversation || !conversation.turns.length) return [];
  if (minutesSince(conversation.updatedAt) > maxAgeMinutes) return [];

  return conversation.turns.slice(-maxTurns);
}

function appendTurn(conversationId, role, text) {
  const data = load();
  purgeStale(data);

  const conversation = data[conversationId] || { turns: [] };
  conversation.turns = [...conversation.turns, { role, text, timestamp: new Date().toISOString() }].slice(
    -STORAGE_CAP
  );
  conversation.updatedAt = new Date().toISOString();
  data[conversationId] = conversation;

  save(data);
}

// One-round-trip clarifying-question state: "we asked X, waiting on the
// reply to combine with the original task." Deliberately separate from
// `turns` - the question and its answer never become context-window turns
// or a store.json history entry, only the final combined exchange does.
// Expires on the same 30-minute session boundary as getRecentTurns, so a
// reply that arrives well after the question was asked is treated as an
// unrelated new message rather than a stale answer.
function getPendingClarification(conversationId, { maxAgeMinutes = 30 } = {}) {
  const data = load();
  if (purgeStale(data)) save(data);

  const pending = data[conversationId]?.pendingClarification;
  if (!pending) return null;
  if (minutesSince(pending.askedAt) > maxAgeMinutes) return null;

  return pending;
}

function setPendingClarification(conversationId, originalInput) {
  const data = load();
  purgeStale(data);

  const conversation = data[conversationId] || { turns: [] };
  conversation.pendingClarification = { originalInput, askedAt: new Date().toISOString() };
  conversation.updatedAt = new Date().toISOString();
  data[conversationId] = conversation;

  save(data);
}

function clearPendingClarification(conversationId) {
  const data = load();
  if (data[conversationId]?.pendingClarification) {
    delete data[conversationId].pendingClarification;
    save(data);
  }
}

module.exports = {
  getRecentTurns,
  appendTurn,
  getPendingClarification,
  setPendingClarification,
  clearPendingClarification,
};
