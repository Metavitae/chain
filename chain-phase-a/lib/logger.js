// Minimal persistent logger - writes timestamped lines to both the console
// and data/logs/server.log, so incidents (e.g. "WhatsApp never responded")
// can be diagnosed after the fact instead of only during a live console
// session that's since scrolled away or been closed.
const fs = require("fs");
const path = require("path");

const LOG_PATH = path.join(__dirname, "..", "data", "logs", "server.log");

function log(...parts) {
  const line = `[${new Date().toISOString()}] ${parts.join(" ")}`;
  console.log(line);
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    fs.appendFileSync(LOG_PATH, line + "\n");
  } catch {
    // Logging must never be the reason a request fails.
  }
}

module.exports = { log };
