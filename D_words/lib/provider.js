// Calls the single cheap/fast model used for the extraction step.
// Both DeepSeek and Mistral expose OpenAI-compatible chat completion endpoints.
// Verify these base URLs/models against current provider docs before going live —
// they're correct as of this writing but providers do revise paths and model names.
const PROVIDERS = {
  deepseek: {
    url: "https://api.deepseek.com/chat/completions",
    keyEnv: "DEEPSEEK_API_KEY",
    modelEnv: "DEEPSEEK_MODEL",
    defaultModel: "deepseek-chat",
  },
  mistral: {
    url: "https://api.mistral.ai/v1/chat/completions",
    keyEnv: "MISTRAL_API_KEY",
    modelEnv: "MISTRAL_MODEL",
    defaultModel: "mistral-small-latest",
  },
};

function isDryRun() {
  const providerName = process.env.EXTRACTION_PROVIDER || "mistral";
  const provider = PROVIDERS[providerName];
  return process.env.DRY_RUN === "1" || !process.env[provider.keyEnv];
}

// messages: [{role: 'system'|'user', content: string}]
// Returns the raw text content of the model's reply.
async function callExtractionModel(messages) {
  const providerName = process.env.EXTRACTION_PROVIDER || "mistral";
  const provider = PROVIDERS[providerName];
  if (!provider) {
    throw new Error(`Unknown EXTRACTION_PROVIDER "${providerName}". Use "deepseek" or "mistral".`);
  }

  if (isDryRun()) {
    return mockExtractionReply(messages);
  }

  const apiKey = process.env[provider.keyEnv];
  const model = process.env[provider.modelEnv] || provider.defaultModel;

  const res = await fetch(provider.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Extraction provider "${providerName}" returned ${res.status}: ${body}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

// No network access required — lets the rest of the pipeline (cut test, template
// assembly, memory, UI) be built and exercised without a live API key.
function mockExtractionReply(messages) {
  const userMessage = messages.find((m) => m.role === "user")?.content || "";
  const lower = userMessage.toLowerCase();
  const isComplex = /(tax|legal|medical|finance|financial|contract|regulat|multi-step|plan(ning)?)/.test(lower);

  return JSON.stringify({
    task: userMessage.trim().slice(0, 240) || "Unclear — the user's description was empty.",
    constraints: ["Keep the output focused on what was actually asked."],
    format: /list|steps|bullet/.test(lower) ? "A short bulleted list." : "A short paragraph.",
    context: "",
    success_criteria: ["The output directly addresses the stated task with nothing extraneous."],
    domain: "",
    location: "",
    complexity: isComplex ? "complex" : "simple",
    clarifying_questions: isComplex
      ? [
          "What specific outcome are you trying to reach?",
          "Are there rules, budgets, or deadlines this has to respect?",
          "Who is this for, and what do they already know?",
          "What would make the result unusable even if it's technically correct?",
        ]
      : [
          "What's this actually for?",
          "Any length or format you need it in?",
        ],
  });
}

module.exports = { callExtractionModel, isDryRun };
