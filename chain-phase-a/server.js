const express = require("express");
const path = require("path");
const { extract } = require("./lib/extract");
const { cutTest, buildPrompt, explainDifferently, TARGET_MODELS } = require("./lib/assemble");
const store = require("./lib/store");
const { orchestrate } = require("./lib/orchestrate");
const budget = require("./lib/budget");
const { availableWorkers } = require("./lib/workers");
const { sendWhatsAppMessage, sendWhatsAppDocument } = require("./lib/whatsapp");
const { wantsDocument, generatePdfBuffer, saveDocument, documentPath } = require("./lib/document");
const fs = require("fs");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function uidOf(req) {
  // Simple per-browser id via header the frontend sets from localStorage.
  return req.get("x-chain-uid") || "anonymous";
}

app.post("/api/extract", async (req, res) => {
  try {
    const fields = await extract(req.body.rawInput || "");
    res.json({ fields });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/assemble", (req, res) => {
  try {
    const { fields, answers = {}, targetModel } = req.body;
    const uid = uidOf(req);
    const cut = cutTest(fields, answers);
    const model = TARGET_MODELS.includes(targetModel) ? targetModel : store.getPreferences(uid).defaultModel || "chatgpt";
    const prompt = buildPrompt(cut, model);

    store.savePreferences(uid, {
      defaultModel: model,
      ...(cut.domain ? { domain: cut.domain } : {}),
      ...(cut.location ? { location: cut.location } : {}),
    });
    const entry = store.addHistoryEntry(uid, { cutFields: cut, targetModel: model, prompt });

    res.json({ prompt, cutFields: cut, targetModel: model, historyId: entry.id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/explain", (req, res) => {
  const { cutFields, variantIndex = 0 } = req.body;
  res.json({ explanation: explainDifferently(cutFields, variantIndex) });
});

app.get("/api/history", (req, res) => {
  res.json({ history: store.getHistory(uidOf(req)) });
});

app.get("/api/preferences", (req, res) => {
  res.json({ preferences: store.getPreferences(uidOf(req)) });
});

// Phase B: raw text in, orchestrated final answer out - no manual model
// picking, no clarifying-question round trip. Skips straight past the
// per-model prompt templates (those exist for humans pasting elsewhere)
// since here Chain is doing the work itself.
app.post("/api/orchestrate", async (req, res) => {
  try {
    const { rawInput, answers = {} } = req.body;
    const fields = await extract(rawInput || "");
    const cut = cutTest(fields, answers);
    // Orchestration doesn't need a per-model template - workers get plain
    // instructions, so reuse the markdown ("chatgpt") shape as a neutral default.
    const prompt = buildPrompt(cut, "chatgpt");

    const result = await orchestrate(prompt, fields.complexity);

    const hasDocument = wantsDocument(rawInput);
    const uid = uidOf(req);
    const entry = store.addHistoryEntry(uid, {
      rawInput,
      cutFields: cut,
      complexity: fields.complexity,
      hasDocument,
      ...result,
    });

    if (hasDocument) {
      const buffer = await generatePdfBuffer("Chain result", result.finalAnswer);
      saveDocument(entry.id, buffer);
    }

    res.json({ ...result, cutFields: cut, complexity: fields.complexity, historyId: entry.id, hasDocument });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/status", (req, res) => {
  res.json({ availableWorkers: availableWorkers(), budget: budget.snapshot() });
});

// Serves a previously generated PDF - only used by the mobile app and
// manual testing; WhatsApp/Telegram get the bytes directly at send time.
app.get("/api/documents/:id.pdf", (req, res) => {
  const id = req.params.id;
  if (!/^[\w-]+$/.test(id)) return res.sendStatus(400); // no path traversal via the id
  const filePath = documentPath(id);
  if (!fs.existsSync(filePath)) return res.sendStatus(404);
  res.type("application/pdf").sendFile(filePath);
});

// --- WhatsApp webhook ---
// GET: Meta's one-time verification handshake when you register the
// callback URL in the app dashboard. It sends a challenge; we echo it back
// only if the verify token matches what you set in .env.
app.get("/webhook/whatsapp", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// POST: actual incoming messages, pushed here by Meta after the webhook
// is verified. Same orchestrate pipeline as Telegram, different transport.
app.post("/webhook/whatsapp", async (req, res) => {
  res.sendStatus(200); // acknowledge immediately - Meta expects a fast response

  let from;
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const message = change?.value?.messages?.[0];
    if (!message || message.type !== "text") return; // ignore non-text, status updates, etc.

    from = message.from;
    const text = message.text.body.trim();

    await sendWhatsAppMessage(from, "Got it - let me find the right AI (or a few) for this...");
    const { rawInput } = { rawInput: text };
    const fields = await extract(rawInput);
    const cut = cutTest(fields, {});
    const prompt = buildPrompt(cut, "chatgpt");
    const result = await orchestrate(prompt, fields.complexity);

    const note =
      result.subtaskCount > 1
        ? `\n\n— pulled together from ${result.workersUsed.join(", ")}`
        : `\n\n— that one came from ${result.workersUsed[0]} 🙂`;

    if (wantsDocument(text)) {
      const buffer = await generatePdfBuffer("Chain result", result.finalAnswer);
      await sendWhatsAppDocument(from, buffer, "chain-result.pdf");
    } else {
      await sendWhatsAppMessage(from, result.finalAnswer + note);
    }
  } catch (err) {
    console.error("WhatsApp webhook error:", err.message);
    if (from) {
      try {
        await sendWhatsAppMessage(
          from,
          `Sorry, I couldn't complete that — ${err.message}. Try rephrasing or breaking it into smaller parts.`
        );
      } catch (sendErr) {
        console.error("WhatsApp failure-notice send also failed:", sendErr.message);
      }
    }
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Chain (Phase A) listening on http://localhost:${PORT}`));
