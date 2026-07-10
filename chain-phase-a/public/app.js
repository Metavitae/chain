function uid() {
  let id = localStorage.getItem("chain-uid");
  if (!id) {
    id = `u-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem("chain-uid", id);
  }
  return id;
}

async function api(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-chain-uid": uid() },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

const els = {
  rawInput: document.getElementById("rawInput"),
  extractBtn: document.getElementById("extractBtn"),
  questions: document.getElementById("questions"),
  result: document.getElementById("result"),
  targetModel: document.getElementById("targetModel"),
  promptOut: document.getElementById("promptOut"),
  copyBtn: document.getElementById("copyBtn"),
  explainBtn: document.getElementById("explainBtn"),
  tweakBtn: document.getElementById("tweakBtn"),
  explainOut: document.getElementById("explainOut"),
  status: document.getElementById("status"),
};

let currentFields = null;
let currentCutFields = null;
let explainIndex = 0;

function setStatus(text) {
  els.status.textContent = text;
}

function renderQuestions(fields) {
  els.questions.innerHTML = "";
  if (!fields.clarifying_questions.length) {
    els.questions.classList.add("hidden");
    return assemble({});
  }
  els.questions.classList.remove("hidden");
  fields.clarifying_questions.forEach((q, i) => {
    const div = document.createElement("div");
    div.className = "q-item";
    div.innerHTML = `<label>${q}</label><input data-q="${i}" placeholder="optional — skip if it doesn't matter" />`;
    els.questions.appendChild(div);
  });
  const goBtn = document.createElement("button");
  goBtn.textContent = "Build the prompt";
  goBtn.onclick = () => {
    const answers = {};
    fields.clarifying_questions.forEach((q, i) => {
      const input = els.questions.querySelector(`input[data-q="${i}"]`);
      if (input && input.value.trim()) answers[q] = input.value.trim();
    });
    assemble(answers);
  };
  els.questions.appendChild(goBtn);
}

async function assemble(answers) {
  setStatus("Assembling…");
  const { prompt, cutFields, targetModel } = await api("/api/assemble", {
    fields: currentFields,
    answers,
    targetModel: els.targetModel.value,
  });
  currentCutFields = cutFields;
  els.targetModel.value = targetModel;
  els.promptOut.textContent = prompt;
  els.result.classList.remove("hidden");
  els.explainOut.classList.add("hidden");
  setStatus("Done.");
}

els.extractBtn.onclick = async () => {
  setStatus("Reading the task…");
  els.result.classList.add("hidden");
  els.questions.classList.add("hidden");
  try {
    const { fields } = await api("/api/extract", { rawInput: els.rawInput.value });
    currentFields = fields;
    renderQuestions(fields);
    setStatus("");
  } catch (err) {
    setStatus(err.message);
  }
};

els.targetModel.onchange = () => {
  if (currentFields) assemble({});
};

els.copyBtn.onclick = async () => {
  await navigator.clipboard.writeText(els.promptOut.textContent);
  setStatus("Copied.");
};

els.explainBtn.onclick = async () => {
  const { explanation } = await api("/api/explain", { cutFields: currentCutFields, variantIndex: explainIndex });
  explainIndex += 1;
  els.explainOut.textContent = explanation;
  els.explainOut.classList.remove("hidden");
};

els.tweakBtn.onclick = () => {
  els.rawInput.focus();
  setStatus("Edit the description above and build again to revise.");
};
