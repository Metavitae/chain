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

const MIC_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>`;

function attachVoiceInput(inputEl) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  const wrap = document.createElement("div");
  wrap.className = "voice-input-wrap";
  inputEl.parentNode.insertBefore(wrap, inputEl);
  wrap.appendChild(inputEl);

  const micBtn = document.createElement("button");
  micBtn.type = "button";
  micBtn.className = "mic-btn";
  micBtn.setAttribute("aria-label", "Voice input");
  micBtn.innerHTML = MIC_ICON_SVG;
  wrap.appendChild(micBtn);

  const recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  let listening = false;

  recognition.addEventListener("result", (event) => {
    inputEl.value = event.results[0][0].transcript;
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  });

  recognition.addEventListener("end", () => {
    listening = false;
    micBtn.classList.remove("listening");
  });

  recognition.addEventListener("error", () => {
    listening = false;
    micBtn.classList.remove("listening");
  });

  micBtn.addEventListener("click", () => {
    if (listening) {
      recognition.stop();
      return;
    }
    try {
      recognition.start();
      listening = true;
      micBtn.classList.add("listening");
    } catch (err) {
      /* recognition already active elsewhere on the page — ignore */
    }
  });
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
    const fieldId = `clarify-${i}-${encodeURIComponent(question).replace(/[^a-zA-Z0-9]/g, "").slice(0, 24)}`;
    wrap.innerHTML = `<label for="${fieldId}">${question}</label><input id="${fieldId}" name="${fieldId}" data-question="${encodeURIComponent(question)}" autocomplete="off" />`;
    list.appendChild(wrap);
    attachVoiceInput(wrap.querySelector("input"));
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
  document.getElementById("dialRow").hidden = true;
  document.getElementById("sendConfirmation").hidden = true;
  document.getElementById("openDestinationBtn").hidden = true;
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

const MODEL_DESTINATIONS = {
  chatgpt: {
    buildUrl: (prompt) => `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`,
    initialMessage: (label) => `Copied — click below to open ${label}.`,
    confirmation: (label) => `Copied — opened ${label} in a new tab, already sent.`,
  },
  claude: {
    buildUrl: (prompt) => `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
    initialMessage: (label) => `Copied — click below to open ${label}, then click the send button once there.`,
    confirmation: (label) => `Copied — opened ${label} in a new tab. Find the send button there and click it when ready.`,
  },
  gemini: {
    buildUrl: () => "https://gemini.google.com/app",
    initialMessage: (label) => `Copied — click below to open ${label}, then paste it into the message box there (Ctrl+V) and click the send button.`,
    confirmation: (label) => `Copied — opened ${label} in a new tab. Paste into the message box there (Ctrl+V), then click the send button.`,
  },
  deepseek: {
    buildUrl: () => "https://chat.deepseek.com/",
    initialMessage: (label) => `Copied — click below to open ${label}, then paste it into the message box there (Ctrl+V) and click the send button.`,
    confirmation: (label) => `Copied — opened ${label} in a new tab. Paste into the message box there (Ctrl+V), then click the send button.`,
  },
  mistral: {
    buildUrl: () => "https://chat.mistral.ai/",
    initialMessage: (label) => `Copied — click below to open ${label}, then paste it into the message box there (Ctrl+V) and click the send button.`,
    confirmation: (label) => `Copied — opened ${label} in a new tab. Paste into the message box there (Ctrl+V), then click the send button.`,
  },
};

function sendToDestination(targetModel, promptText) {
  navigator.clipboard.writeText(promptText).catch(() => {});
  const destination = MODEL_DESTINATIONS[targetModel];
  const label = MODEL_LABELS[targetModel];

  const line = document.getElementById("sendConfirmation");
  line.textContent = destination.initialMessage(label);
  line.hidden = false;

  const openBtn = document.getElementById("openDestinationBtn");
  openBtn.textContent = `Open ${label} now`;
  openBtn.hidden = false;
  openBtn.onclick = () => {
    window.open(destination.buildUrl(promptText), "_blank", "noopener");
    line.textContent = destination.confirmation(label);
  };
}

function handleTargetModelChange() {
  if (!currentCutFields) return;
  const targetModel = selectedTargetModel();
  const promptText = buildPrompt(currentCutFields, targetModel);
  document.getElementById("finalPrompt").textContent = promptText;
  document.getElementById("resultModelName").textContent = MODEL_LABELS[targetModel];
  preferences = { ...preferences, defaultModel: targetModel };
  apiFetch("/api/preferences", { method: "POST", body: JSON.stringify({ defaultModel: targetModel }) }).catch(() => {});

  sendToDestination(targetModel, promptText);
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
document.getElementById("happyBtn").addEventListener("click", () => {
  document.getElementById("dialRow").hidden = false;
});
document
  .getElementById("targetModelGroup")
  .querySelectorAll('input[name="targetModel"]')
  .forEach((input) => input.addEventListener("change", handleTargetModelChange));
document.getElementById("tweakBtn").addEventListener("click", handleTweak);
document.getElementById("newBtn").addEventListener("click", handleStartNew);

attachVoiceInput(document.getElementById("rawInput"));

init();
