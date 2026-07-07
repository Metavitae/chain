---
name: run-d-words
description: Build, run, and drive the D words web app (prompt-structuring tool). Use when asked to start D words, run it in dry-run mode, take a screenshot of its UI, or interact with the running app end-to-end (task input -> clarify -> result -> send-to-model flow).
---

D words is a plain Express + static-HTML/JS web app (no build step, no
frontend framework). It's driven by launching `server.js` in dry-run
mode (no live API keys needed) and then scripting a headless Chromium
browser with Playwright via `.claude/skills/run-d-words/driver.mjs`.

All paths below are relative to `D_words/` (this app's root).

## Prerequisites

Playwright's bundled Chromium needs its Linux shared libs. If the
container doesn't already have them:

```bash
npx --prefix .claude/skills/run-d-words playwright install --with-deps chromium
```

If `--with-deps` can't `sudo apt-get` in your container, run the
`apt-get install` it prints manually, then re-run without
`--with-deps`.

## Setup

The driver has its own `package.json` (kept separate from the app's
own dependencies) — install once:

```bash
cd .claude/skills/run-d-words && npm install && npx playwright install chromium
```

No env vars are required to run the app in dry-run mode — `DRY_RUN=1`
(set at launch, below) skips all live extraction/LLM provider calls.

## Build

No build step. `public/` is served as-is; `server.js` runs directly
under Node.

## Run (agent path)

1. Start the server in dry-run mode on a scratch port (don't reuse
   3000 — that's commonly already running as the human's own dev
   server; check with `ps aux | grep server.js` before killing
   anything):

```bash
DRY_RUN=1 PORT=3457 node server.js > /tmp/d-words-server.log 2>&1 &
echo $! > /tmp/d-words-server.pid
timeout 20 bash -c 'until curl -sf http://localhost:3457/api/session >/dev/null; do sleep 0.5; done'
```

2. Run the driver against it:

```bash
node .claude/skills/run-d-words/driver.mjs http://localhost:3457
```

This drives the full user flow twice (once to read the pre-click
message, once with `window.open` stubbed to read the post-click
message without actually opening tabs): fill the task textarea ->
click "Build it" -> skip the clarify step if shown -> click "I'm happy
with this" -> cycle every destination radio (gemini, deepseek,
mistral, chatgpt, claude) -> capture both the "initial" (pre-click)
and "confirm" (post-click, after "Open ... now") message strings.

It prints a JSON summary to stdout and writes a full-page screenshot
of the result screen to `.claude/skills/run-d-words/screenshot.png`.
**Look at the screenshot** — the JSON alone won't catch a layout or
CSS regression.

3. Stop the server you started, using the PID captured at launch
   (`env`-var assignments like `PORT=3457` aren't part of a process's
   argv, so `pgrep -f "PORT=3457 ..."` silently matches nothing — the
   `$!`-captured PID is the reliable way to target only the instance
   you started, leaving any pre-existing dev server alone):

```bash
kill "$(cat /tmp/d-words-server.pid)"
```

## Run (human path)

```bash
npm run dev   # DRY_RUN=1 node server.js, listens on :3000
```

Open `http://localhost:3000` in a real browser. Ctrl-C to stop. Not
useful for an agent — no window to look at headlessly, hence the
driver above.

## Test

No test suite in this repo (`package.json` has no `test` script).
The driver above is the verification path.

---

## Gotchas

- **Port 3000 is often already occupied** by the human's own running
  `npm run dev` — check `ps aux | grep server.js` and the process's
  `/proc/<pid>/environ` for `PORT=`/`DRY_RUN=` before killing anything.
  Launch the agent driver on a different port (3457 above) instead of
  fighting over 3000.
- **The result screen has two distinct confirmation messages**, not
  one: `#sendConfirmation` shows an "initial" string the instant you
  pick a destination radio, then gets overwritten with a different
  "confirm" string only after you click the `#openDestinationBtn`
  ("Open ... now") button. A screenshot taken right after selecting a
  radio will only ever show the initial string — click the button
  first if you need the other one.
- **`window.open` actually opens tabs** in a real (non-headless
  Playwright) run. The driver stubs `window.open = () => ({closed:
  true})` via `page.evaluate` before exercising the post-click path so
  it doesn't spawn real tabs to chatgpt.com/claude.ai/etc.
- **Chromium download is ~300MB** the first time
  (`playwright install chromium`) — it's cached under
  `~/.cache/ms-playwright/` afterwards, so subsequent runs in the same
  container are instant.
