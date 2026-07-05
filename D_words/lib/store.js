// Plain JSON-file memory. This is storage, not inference — no model call happens
// here, so it costs nothing per the "remember across sessions, no token cost" requirement.
const fs = require("fs");
const path = require("path");

const STORE_PATH = path.join(__dirname, "..", "data", "store.json");
const HISTORY_LIMIT = 50;

function load() {
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    return { users: {} };
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2));
}

function getUser(uid) {
  const data = load();
  return data.users[uid] || { preferences: {}, history: [] };
}

function getPreferences(uid) {
  return getUser(uid).preferences || {};
}

function savePreferences(uid, preferences) {
  const data = load();
  const user = data.users[uid] || { preferences: {}, history: [] };
  user.preferences = { ...user.preferences, ...preferences };
  data.users[uid] = user;
  save(data);
  return user.preferences;
}

function addHistoryEntry(uid, entry) {
  const data = load();
  const user = data.users[uid] || { preferences: {}, history: [] };
  const record = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, timestamp: new Date().toISOString(), ...entry };
  user.history = [record, ...(user.history || [])].slice(0, HISTORY_LIMIT);
  data.users[uid] = user;
  save(data);
  return record;
}

function getHistory(uid) {
  return getUser(uid).history || [];
}

function getHistoryEntry(uid, id) {
  return getHistory(uid).find((entry) => entry.id === id) || null;
}

module.exports = { getPreferences, savePreferences, addHistoryEntry, getHistory, getHistoryEntry };
