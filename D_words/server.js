require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const path = require("path");

const { extract } = require("./lib/extract");
const { cutTest, buildPrompt, explainDifferently, TARGET_MODELS } = require("./lib/assemble");
const { lookupIndustryContext } = require("./lib/publicData");
const store = require("./lib/store");
const { isDryRun } = require("./lib/provider");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.get("/lib/assemble.js", (req, res) => {
  res.sendFile(path.join(__dirname, "lib", "assemble.js"));
});

function requireUid(req, res, next) {
  const uid = req.header("x-uid") || req.query.uid;
  if (!uid) {
    return res.status(400).json({ error: "Missing uid. The client should generate one and send it as X-Uid." });
  }
  req.uid = uid;
  next();
}

app.get("/api/session", (req, res) => {
  res.json({ uid: crypto.randomUUID(), dryRun: isDryRun() });
});

app.post("/api/extract", async (req, res) => {
  const { rawInput, location, domain } = req.body || {};
  try {
    const fields = await extract(rawInput);
    const publicContext = await lookupIndustryContext({
      location: location || fields.location,
      domain: domain || fields.domain,
    });
    if (publicContext) {
      fields.context = [fields.context, publicContext].filter(Boolean).join(" ");
    }
    res.json({ fields });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/assemble", requireUid, (req, res) => {
  const { rawInput, fields, answers, targetModel } = req.body || {};
  if (!fields) return res.status(400).json({ error: "Missing extracted fields." });
  if (!TARGET_MODELS.includes(targetModel)) {
    return res.status(400).json({ error: `targetModel must be one of: ${TARGET_MODELS.join(", ")}` });
  }

  const cutFields = cutTest(fields, answers || {});
  const finalPrompt = buildPrompt(cutFields, targetModel);
  const explain = explainDifferently(cutFields, 0);

  const record = store.addHistoryEntry(req.uid, {
    rawInput: rawInput || "",
    cutFields,
    targetModel,
    finalPrompt,
  });

  res.json({ promptId: record.id, finalPrompt, explain, cutFields });
});

app.get("/api/explain/:promptId", requireUid, (req, res) => {
  const entry = store.getHistoryEntry(req.uid, req.params.promptId);
  if (!entry) return res.status(404).json({ error: "Prompt not found." });
  const variant = parseInt(req.query.variant, 10) || 0;
  res.json({ explain: explainDifferently(entry.cutFields, variant) });
});

app.get("/api/preferences", requireUid, (req, res) => {
  res.json({ preferences: store.getPreferences(req.uid) });
});

app.post("/api/preferences", requireUid, (req, res) => {
  const preferences = store.savePreferences(req.uid, req.body || {});
  res.json({ preferences });
});

app.get("/api/history", requireUid, (req, res) => {
  res.json({ history: store.getHistory(req.uid) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`D words running at http://localhost:${PORT}${isDryRun() ? " (dry run — no live API key set)" : ""}`);
});
