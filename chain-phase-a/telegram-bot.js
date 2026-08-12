// Long-polling Telegram bot. Deliberately dependency-free (plain fetch)
// to avoid pulling in a heavy library for something this simple.
// Talks to Chain's own local server rather than re-implementing the pipeline.
const logger = require("./lib/logger");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAIN_URL = process.env.CHAIN_URL || "http://localhost:3000";
const API = `https://api.telegram.org/bot${TOKEN}`;

if (!TOKEN) {
  logger.log("TELEGRAM_BOT_TOKEN is not set - see .env.example. Exiting.");
  process.exit(1);
}

let offset = 0;

async function getUpdates() {
  const res = await fetch(`${API}/getUpdates?timeout=30&offset=${offset}`);
  const data = await res.json();
  return data.result || [];
}

async function sendMessage(chatId, text) {
  // Telegram caps messages around 4096 chars - split long answers.
  const chunks = text.match(/[\s\S]{1,3900}/g) || [text];
  for (const chunk of chunks) {
    await fetch(`${API}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: chunk }),
    });
  }
}

async function sendDocument(chatId, buffer, filename) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("document", new Blob([buffer], { type: "application/pdf" }), filename);
  const res = await fetch(`${API}/sendDocument`, { method: "POST", body: form });
  const data = await res.json();
  if (!data.ok) throw new Error(data.description || "Telegram sendDocument failed");
}

async function handleMessage(msg) {
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();
  if (!text) return;

  if (text === "/start") {
    return sendMessage(
      chatId,
      "Hi! Send me a task in plain language, and I'll find the right AI (or split it across a few and stitch the results together) - then send back one clean answer."
    );
  }

  if (text.startsWith("/audit ")) {
    const url = text.slice("/audit ".length).trim();
    try {
      const res = await fetch(`${CHAIN_URL}/api/audit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      return sendMessage(chatId, JSON.stringify(data, null, 2));
    } catch (err) {
      logger.log(`Telegram audit FAILED for chat ${chatId} (${url}): ${err.message}`);
      return sendMessage(chatId, `Couldn't audit that URL - ${err.message}`);
    }
  }

  if (text === "/status") {
    const res = await fetch(`${CHAIN_URL}/api/status`);
    const status = await res.json();
    const usedToday = Object.entries(status.budget);
    const usageLines = usedToday.length
      ? usedToday.map(([p, b]) => `${p}: ${b.used} call${b.used === 1 ? "" : "s"} today${b.exhausted ? " (out for today)" : ""}`)
      : ["Nothing's been used yet today."];
    return sendMessage(
      chatId,
      `Here's who's available and how much they've done today:\n\nAvailable: ${status.availableWorkers.join(", ") || "none yet - add an API key to .env"}\n\n${usageLines.join("\n")}`
    );
  }

  await sendMessage(chatId, "Got it - let me find the right AI (or a few) for this...");
  try {
    const res = await fetch(`${CHAIN_URL}/api/orchestrate`, {
      method: "POST",
      // Prefixed so it can't collide with mobile's bare device uid or
      // WhatsApp's "whatsapp:<phone>" key - same identity is used for both
      // store.js history and lib/conversation.js's conversational memory.
      headers: { "Content-Type": "application/json", "x-chain-uid": `telegram:${chatId}` },
      body: JSON.stringify({ rawInput: text }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Something went wrong.");

    if (data.clarifying) {
      return sendMessage(chatId, data.question);
    }

    const note =
      data.subtaskCount > 1
        ? `\n\n— pulled together from ${data.workersUsed.join(", ")}`
        : `\n\n— that one came from ${data.workersUsed[0]} 🙂`;

    if (data.hasDocument) {
      const pdfRes = await fetch(`${CHAIN_URL}/api/documents/${data.historyId}.pdf`);
      const buffer = Buffer.from(await pdfRes.arrayBuffer());
      await sendDocument(chatId, buffer, "chain-result.pdf");
    } else {
      await sendMessage(chatId, data.finalAnswer + note);
    }
  } catch (err) {
    logger.log(`Telegram orchestrate FAILED for chat ${chatId}: ${err.message}`);
    await sendMessage(chatId, `Sorry, I couldn't complete that — ${err.message}. Try rephrasing or breaking it into smaller parts.`);
  }
}

async function loop() {
  logger.log("Chain's Telegram bot is running (long-polling)...");
  for (;;) {
    try {
      const updates = await getUpdates();
      for (const update of updates) {
        offset = update.update_id + 1;
        if (update.message) await handleMessage(update.message);
      }
    } catch (err) {
      logger.log(`Telegram poll error: ${err.message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

loop();
