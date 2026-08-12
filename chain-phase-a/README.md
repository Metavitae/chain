# Chain — Phase A

Turns a rough, plain-language task description into a clear, well-structured
prompt for Claude, ChatGPT, Gemini, or Mistral. This is the
prompt-crafting core; Phase B (later, not built yet) will route the finished
prompt across multiple AI workers.

## How it works

1. **Extract** (the only step that calls a model) — your text goes to one
   cheap/fast model, which pulls out task, constraints, format, context,
   success criteria, and decides how many clarifying questions are actually
   needed (3 by default, more only for genuinely complex or regulated tasks).
2. **Clarify** — answer as many questions as you want. Unanswered ones are
   dropped, not treated as blockers.
3. **Assemble** (no second model call) — a deterministic cut test drops
   anything that wouldn't change the output, then plain code templates the
   final prompt: XML sections for Claude, markdown headers for everything else.
4. **Walk me through it** — re-explains the same structure differently each
   click, generated from the same data, no extra model call.
5. Preferences and prompt history persist in `data/store.json` — plain
   storage, not inference, so remembering you costs nothing.

## Setup

```bash
npm install
cp .env.example .env
# fill in OPENROUTER_API_KEY
npm start
```

Open http://localhost:3000 (or whatever `PORT` you set).

### Running without an API key

```bash
npm run dev
```

Sets `DRY_RUN=1`, swapping the real API call for a mocked extraction so you
can exercise the whole pipeline with no key and no cost.

## Structure

```
server.js          Express app: static files + API routes
lib/provider.js     Calls the extraction model (or mocks it in dry-run)
lib/extract.js      Extraction system prompt + response validation
lib/assemble.js     Cut test, per-target-model templates, explain-differently
lib/store.js        JSON-file preferences + history, keyed by uid
public/             Frontend: index.html, styles.css, app.js
```

## Phase B — the orchestrator

Given a raw task, `POST /api/orchestrate` runs the whole pipeline with no
manual model picking:

1. Extract (same as Phase A) - also decides complexity.
2. Split (lib/split.js) - simple tasks skip this entirely. Complex/
   regulated tasks get one model call that decides whether splitting into
   2-4 independent subtasks would actually help, and does it if so.
3. Route each subtask (lib/router.js) - picks the best available
   worker per subtask based on a rough affinity list and which providers
   still have free-tier headroom left today (lib/budget.js).
4. Run each subtask on its assigned worker (lib/workers/).
5. Aggregate (lib/aggregate.js) - one subtask: returned as-is. Multiple
   subtasks: one more model call merges them into a single coherent answer,
   not a labeled concatenation.

### Workers

lib/workers/{openai,anthropic,openrouter,huggingface,cloudflare}.js -
each exposes available() (just checks its env key is set) and call(prompt).
A worker with no key present is simply skipped by the router, not an error.
(mistral, gemini, groq, cohere removed 2026-07-12 - each had a ToS
conflict with Chain's reselling/aggregator use case; cerebras removed
2026-08-12 - its "free tier" was actually a $5/30-day trial, not
permanent; see router.js's AFFINITY comment for the per-provider reasons.)

### Budget

lib/budget.js tracks calls per provider per day against rough estimated
free-tier ceilings (see DAILY_LIMITS - adjust these to match your actual
plans). This is a soft guide to spread load, not a hard enforcement layer.

### Telegram front end

npm run bot

Requires TELEGRAM_BOT_TOKEN in .env (get one free from @BotFather) and
Chain's own server running separately (npm start). The bot talks to
Chain's local API - it doesn't reimplement the pipeline. Commands: send any
task in plain language, or /status to check available workers and budget.

### Status endpoint

GET /api/status - which workers are available, and today's budget
snapshot for each. Used by the Telegram bot's /status, and useful for
checking setup from a browser too.
