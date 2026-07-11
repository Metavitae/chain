const express = require("express");
const path = require("path");
const { extract } = require("./lib/extract");
const { cutTest, buildPrompt, explainDifferently, TARGET_MODELS } = require("./lib/assemble");
const store = require("./lib/store");
const { orchestrate } = require("./lib/orchestrate");
const { auditUrl } = require("./lib/audit");
const budget = require("./lib/budget");
const { availableWorkers } = require("./lib/workers");
const { sendWhatsAppMessage, sendWhatsAppDocument } = require("./lib/whatsapp");
const { wantsDocument, generatePdfBuffer, saveDocument, documentPath } = require("./lib/document");
const logger = require("./lib/logger");
const conversation = require("./lib/conversation");
const fs = require("fs");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// The bundled public/ frontend is same-origin, so it never needed this -
// but the Expo mobile app's web target runs on its own dev-server origin
// (e.g. localhost:8082) and hits this API cross-origin, which browsers
// block by default. Native iOS/Android builds aren't affected; CORS is a
// browser-only restriction.
app.use("/api", (req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type, x-chain-uid");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Persisted so incidents (e.g. "a webhook message got no response") can be
// diagnosed after the fact - see lib/logger.js. Scoped to /api and /webhook
// only; the static frontend's asset requests aren't worth the noise.
app.use((req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/webhook")) {
    const start = Date.now();
    res.on("finish", () => {
      logger.log(`${req.method} ${req.path} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
  }
  next();
});

function uidOf(req) {
  // Simple per-browser id via header the frontend sets from localStorage.
  // Also doubles as the conversation-memory key for HTTP callers (mobile's
  // random uid, Telegram's self-prefixed "telegram:<chatId>") - see
  // conversation-memory-design.md.
  return req.get("x-chain-uid") || "anonymous";
}

function isSkipReply(text) {
  const normalized = text.trim().toLowerCase().replace(/[.!,]+$/, "");
  return normalized === "skip" || normalized === "go ahead";
}

// Shared by /api/orchestrate and the WhatsApp webhook - the one place the
// full pipeline (recall recent turns -> extract with context -> maybe ask a
// clarifying question -> orchestrate -> persist) lives, instead of two
// hand-maintained copies. conversationId is also the store.js history key,
// so every channel's history and conversational memory line up under the
// same identity.
//
// Clarifying questions (decided 2026-07-10): only asked for complex/
// regulated tasks, never simple ones - a WhatsApp/Telegram round trip isn't
// worth the latency otherwise. At most one round trip per task: if a pending
// question is waiting on this conversation, the reply ("skip"/"go ahead" to
// decline, anything else as added context) gets combined with the original
// input and re-extracted, and the result proceeds straight to orchestration
// even if that second extraction also turns up clarifying questions. Neither
// the question nor its answer becomes a store.json history entry or a
// conversation.js context turn - only the final completed exchange does.
async function runOrchestration(conversationId, rawInput, answers = {}) {
  const pending = conversation.getPendingClarification(conversationId);
  let effectiveInput = rawInput;

  if (pending) {
    conversation.clearPendingClarification(conversationId);
    effectiveInput = isSkipReply(rawInput) ? pending.originalInput : `${pending.originalInput}\n\n${rawInput}`;
  }

  const recentTurns = conversation.getRecentTurns(conversationId);
  const fields = await extract(effectiveInput, { conversationTurns: recentTurns });

  const shouldAsk =
    !pending &&
    fields.clarifying_questions.length > 0 &&
    (fields.complexity === "complex" || fields.complexity === "regulated");

  if (shouldAsk) {
    conversation.setPendingClarification(conversationId, rawInput);
    const question =
      fields.clarifying_questions.length === 1
        ? fields.clarifying_questions[0]
        : fields.clarifying_questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
    return { clarifying: true, question };
  }

  const cut = cutTest(fields, answers);
  // Orchestration doesn't need a per-model template - workers get plain
  // instructions, so reuse the markdown ("chatgpt") shape as a neutral default.
  const prompt = buildPrompt(cut, "chatgpt");
  const result = await orchestrate(prompt, fields.complexity);
  const hasDocument = wantsDocument(effectiveInput);

  const entry = store.addHistoryEntry(conversationId, {
    rawInput: effectiveInput,
    cutFields: cut,
    complexity: fields.complexity,
    hasDocument,
    ...result,
  });

  conversation.appendTurn(conversationId, "user", effectiveInput);
  conversation.appendTurn(conversationId, "chain", result.finalAnswer);

  const pdfBuffer = hasDocument ? await generatePdfBuffer("Chain result", result.finalAnswer) : null;

  return { clarifying: false, fields, cut, result, entry, hasDocument, pdfBuffer };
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
    const uid = uidOf(req);
    const outcome = await runOrchestration(uid, rawInput || "", answers);

    if (outcome.clarifying) {
      return res.json({ clarifying: true, question: outcome.question });
    }

    const { fields, cut, result, entry, hasDocument, pdfBuffer } = outcome;
    if (hasDocument) saveDocument(entry.id, pdfBuffer);

    res.json({ ...result, cutFields: cut, complexity: fields.complexity, historyId: entry.id, hasDocument });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// K.shing's web-visibility audit: deterministic signal checks (pricing,
// FAQ, structured data, service area, reviews) against one public URL - see
// webfetch-audit-design.md. No AI call, no gating by sender.
app.post("/api/audit", async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: "Missing url" });
    const result = await auditUrl(url);
    res.json(result);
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
    logger.log("WhatsApp webhook verification succeeded");
    res.status(200).send(challenge);
  } else {
    logger.log(`WhatsApp webhook verification FAILED (mode=${mode})`);
    res.sendStatus(403);
  }
});

// POST: actual incoming messages, pushed here by Meta after the webhook
// is verified. Same orchestrate pipeline as Telegram, different transport.
app.post("/webhook/whatsapp", async (req, res) => {
  res.sendStatus(200); // acknowledge immediately - Meta expects a fast response

  let from;
  try {
    const waEntry = req.body.entry?.[0];
    const change = waEntry?.changes?.[0];
    const message = change?.value?.messages?.[0];
    if (!message || message.type !== "text") return; // ignore non-text, status updates, etc.

    from = message.from;
    const text = message.text.body.trim();
    const conversationId = `whatsapp:${from}`;
    logger.log(`WhatsApp inbound from ${from}: "${text}"`);

    // /audit <url> - K.shing's web-visibility scorecard. Explicit command
    // only (not NLP-detected), open to any sender - see
    // webfetch-audit-design.md. Bypasses the orchestrate pipeline entirely:
    // no LLM call, no clarifying-question round trip.
    if (text.startsWith("/audit ")) {
      const url = text.slice("/audit ".length).trim();
      try {
        const result = await auditUrl(url);
        await sendWhatsAppMessage(from, JSON.stringify(result, null, 2));
        logger.log(`WhatsApp audit reply sent to ${from} for ${url}`);
      } catch (err) {
        await sendWhatsAppMessage(from, `Couldn't audit that URL - ${err.message}`);
        logger.log(`WhatsApp audit FAILED for ${from} (${url}): ${err.message}`);
      }
      return;
    }

    await sendWhatsAppMessage(from, "Got it - let me find the right AI (or a few) for this...");
    logger.log(`WhatsApp ack sent to ${from}`);

    const outcome = await runOrchestration(conversationId, text);

    if (outcome.clarifying) {
      await sendWhatsAppMessage(from, outcome.question);
      logger.log(`WhatsApp clarifying question sent to ${from}`);
      return;
    }

    const { result, hasDocument, pdfBuffer } = outcome;

    const note =
      result.subtaskCount > 1
        ? `\n\n— pulled together from ${result.workersUsed.join(", ")}`
        : `\n\n— that one came from ${result.workersUsed[0]} 🙂`;

    if (hasDocument) {
      await sendWhatsAppDocument(from, pdfBuffer, "chain-result.pdf");
    } else {
      await sendWhatsAppMessage(from, result.finalAnswer + note);
    }
    logger.log(`WhatsApp reply sent to ${from} (workers: ${result.workersUsed.join(", ")})`);
  } catch (err) {
    logger.log(`WhatsApp webhook ERROR for ${from || "unknown"}: ${err.message}`);
    console.error("WhatsApp webhook error:", err.message);
    if (from) {
      try {
        // Deliberately generic - err.message can be a raw provider error
        // (e.g. a JSON-blob 429 response), which should never reach a real
        // user's WhatsApp. Full detail stays in the logger/console lines above.
        await sendWhatsAppMessage(
          from,
          "Sorry, I couldn't complete that — the AI workers hit a snag. Try again in a minute, or rephrase / break it into smaller parts."
        );
      } catch (sendErr) {
        logger.log(`WhatsApp failure-notice send ALSO failed for ${from}: ${sendErr.message}`);
        console.error("WhatsApp failure-notice send also failed:", sendErr.message);
      }
    }
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => logger.log(`Chain (Phase A) listening on http://localhost:${PORT}`));
