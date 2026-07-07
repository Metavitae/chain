const MODEL_LABELS = { chatgpt: "ChatGPT", gemini: "Gemini", claude: "Claude", deepseek: "DeepSeek", mistral: "Mistral" };
const UID_KEY = "dwords_uid";

function getUid() {
  let uid = localStorage.getItem(UID_KEY);
  if (!uid) {
    uid = crypto.randomUUID();
    localStorage.setItem(UID_KEY, uid);
  }
  return uid;
}

const uid = getUid();
const steps = ["input", "clarify", "result"];
let currentFields = null;
let currentCutFields = null;
let currentRawInput = "";
let currentPromptId = null;
let explainVariant = 0;
let preferences = {};

function showStep(name) {
  for (const step of steps) {
    document.getElementById(`step-${step}`).hidden = step !== name;
  }
}

function selectedTargetModel() {
  return document.querySelector('input[name="targetModel"]:checked').value;
}

function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", "X-Uid": uid, ...(options.headers || {}) },
  });
}

async function init() {
  try {
    const res = await fetch("/api/session");
    const data = await res.json();
    document.getElementById("statusLamp").hidden = !data.dryRun;
  } catch (err) {
    /* status lamp is cosmetic — safe to skip on failure */
  }

  try {
    const res = await apiFetch(`/api/preferences?uid=${uid}`);
    const data = await res.json();
    preferences = data.preferences || {};
    if (preferences.defaultModel) {
      const input = document.querySelector(`input[name="targetModel"][value="${preferences.defaultModel}"]`);
      if (input) input.checked = true;
    }
  } catch (err) {
    /* preferences are a nice-to-have, not required to use the tool */
  }
}

function showInputError(message) {
  const el = document.getElementById("inputError");
  el.textContent = message;
  el.hidden = !message;
}

async function handleGenerate() {
  const rawInput = document.getElementById("rawInput").value.trim();
  showInputError("");
  if (!rawInput) {
    showInputError("Describe the task first.");
    return;
  }

  currentRawInput = rawInput;
  const targetModel = selectedTargetModel();
  const btn = document.getElementById("generateBtn");
  btn.disabled = true;

  try {
    const res = await apiFetch("/api/extract", {
      method: "POST",
      body: JSON.stringify({ rawInput, location: preferences.location, domain: preferences.domain }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Something went wrong.");

    currentFields = data.fields;

    if (currentFields.clarifying_questions.length > 0) {
      renderClarify(currentFields.clarifying_questions);
      showStep("clarify");
    } else {
      await assembleAndShow({});
    }
  } catch (err) {
    showInputError(err.message);
  } finally {
    btn.disabled = false;
  }
}

function renderClarify(questions) {
  const list = document.getElementById("clarifyList");
  list.innerHTML = "";
  questions.forEach((question, i) => {
    const wrap = document.createElement("div");
    wrap.className = "clarify-item";
    wrap.innerHTML = `<label for="clarify-${i}">${question}</label><input id="clarify-${i}" data-question="${encodeURIComponent(question)}" />`;
    list.appendChild(wrap);
  });
}

function collectAnswers() {
  const answers = {};
  document.querySelectorAll("#clarifyList input").forEach((input) => {
    const question = decodeURIComponent(input.dataset.question);
    if (input.value.trim()) answers[question] = input.value.trim();
  });
  return answers;
}

async function assembleAndShow(answers) {
  const targetModel = selectedTargetModel();
  const res = await apiFetch("/api/assemble", {
    method: "POST",
    body: JSON.stringify({ rawInput: currentRawInput, fields: currentFields, answers, targetModel }),
  });
  const data = await res.json();
  if (!res.ok) {
    showInputError(data.error || "Couldn't build the prompt.");
    showStep("input");
    return;
  }

  currentPromptId = data.promptId;
  currentCutFields = data.cutFields;
  explainVariant = 0;
  document.getElementById("finalPrompt").textContent = data.finalPrompt;
  document.getElementById("resultModelName").textContent = MODEL_LABELS[targetModel];
  document.getElementById("explainLine").hidden = true;
  showStep("result");

  const newPreferences = { defaultModel: targetModel };
  if (currentFields.location) newPreferences.location = currentFields.location;
  if (currentFields.domain) newPreferences.domain = currentFields.domain;
  preferences = { ...preferences, ...newPreferences };
  apiFetch("/api/preferences", { method: "POST", body: JSON.stringify(newPreferences) }).catch(() => {});
}

async function handleExplain() {
  const line = document.getElementById("explainLine");
  if (!currentPromptId) return;

  try {
    const res = await apiFetch(`/api/explain/${currentPromptId}?variant=${explainVariant}&uid=${uid}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    line.textContent = data.explain;
    line.hidden = false;
    explainVariant += 1;
  } catch (err) {
    line.textContent = "Couldn't pull that up right now.";
    line.hidden = false;
  }
}

function handleTargetModelChange() {
  if (!currentCutFields) return;
  const targetModel = selectedTargetModel();
  document.getElementById("finalPrompt").textContent = buildPrompt(currentCutFields, targetModel);
  document.getElementById("resultModelName").textContent = MODEL_LABELS[targetModel];
  preferences = { ...preferences, defaultModel: targetModel };
  apiFetch("/api/preferences", { method: "POST", body: JSON.stringify({ defaultModel: targetModel }) }).catch(() => {});
}

function handleTweak() {
  document.getElementById("rawInput").value = currentRawInput;
  showInputError("");
  showStep("input");
}

function handleStartNew() {
  document.getElementById("rawInput").value = "";
  currentFields = null;
  currentRawInput = "";
  currentPromptId = null;
  showInputError("");
  showStep("input");
}

document.getElementById("generateBtn").addEventListener("click", handleGenerate);
document.getElementById("clarifyContinueBtn").addEventListener("click", () => assembleAndShow(collectAnswers()));
document.getElementById("clarifySkipBtn").addEventListener("click", () => assembleAndShow({}));
document.getElementById("copyBtn").addEventListener("click", () => {
  navigator.clipboard.writeText(document.getElementById("finalPrompt").textContent);
});
document.getElementById("explainBtn").addEventListener("click", handleExplain);
document
  .getElementById("targetModelGroup")
  .querySelectorAll('input[name="targetModel"]')
  .forEach((input) => input.addEventListener("change", handleTargetModelChange));
document.getElementById("tweakBtn").addEventListener("click", handleTweak);
document.getElementById("newBtn").addEventListener("click", handleStartNew);

init();
