# D words

Turns a rough, plain-language description of a task into a clear, well-structured
prompt for ChatGPT, Gemini, Claude, DeepSeek, or Mistral.

Strategic brief and decisions: `projects/d-words/README.md` in the Internal OS.
This file is just how to run the code.

## How it works

1. **Extract** (the only step that calls a model): your free text goes to a
   single cheap/fast model (DeepSeek or Mistral) which pulls out task,
   constraints, format, context, success criteria, and decides how many
   clarifying questions are actually needed (≤3 by default, more only for
   genuinely complex or regulated tasks).
2. **Clarify**: you answer as many of those questions as you want. Unanswered
   ones are simply dropped, not treated as blockers.
3. **Assemble** (no second model call): a deterministic "cut test" drops
   anything that wouldn't change the output, then plain code templates the
   final prompt — XML-style sections for Claude, markdown headers for
   everything else.
4. **Walk me through it**: re-explains the same structure in a different way
   each time you click it, generated from the same extracted data — no extra
   model call.
5. **Tweak this / Start something new**: revise the current prompt or branch
   into a related one, carrying your saved preferences (default model,
   location, domain) forward either way.

Your preferences and prompt history persist in `data/store.json` — plain
storage, not inference, so remembering you costs nothing.

## Setup

```bash
npm install
cp .env.example .env
# fill in DEEPSEEK_API_KEY or MISTRAL_API_KEY, and set EXTRACTION_PROVIDER
npm start
```

Open http://localhost:3000 (or whatever `PORT` you set).

### Running without an API key

```bash
npm run dev
```

This sets `DRY_RUN=1`, which swaps the real API call for a mocked extraction
so you can exercise the full UI and pipeline (clarifying questions, cut test,
templates, memory) with no key and no network call. The panel shows a
"Practice mode — no live connection yet" notice whenever dry-run is active.

## What's real vs. stubbed

- Extraction, cut test, template assembly, explain-differently, memory, and
  preferences are fully implemented and covered by the dry-run pipeline test.
- `lib/publicData.js` (the INEGI/datos.gob.mx and Census/BLS industry-context
  lookups) is a documented stub that returns `null` by default. Wiring real
  endpoints in is intentionally left for when there's an actual pilot user
  and a verified API contract — a fabricated or unverified lookup would be
  worse than no lookup at all, since a hollow match is treated the same as no
  match per the project spec.

## Structure

```
server.js          Express app: static file serving + API routes
lib/provider.js     Calls the extraction model (or mocks it in dry-run)
lib/extract.js      Extraction system prompt + response parsing/validation
lib/assemble.js     Cut test, per-target-model templates, explain-differently
lib/store.js        JSON-file backed preferences + history, keyed by uid
lib/publicData.js   Public industry-data lookup stub (see above)
public/             Frontend: index.html, styles.css, app.js
```
