# Chain — Budget & fallback policy

## What Chain does NOT do
It does not enforce invented daily call limits. An earlier version of `budget.js` guessed numbers (500/500/1500/200/200) for providers - those were never specified by the founder and were misleading, especially for providers like ChatGPT/Claude whose real free tiers are thin-to-nonexistent. That guessing was removed.

## What Chain actually does
1. **Try the best-fit provider first**, per `router.js`'s affinity list for the task's complexity (simple/complex/regulated).
2. **Only react to a real signal.** If a provider's API responds with an actual quota/rate-limit error (HTTP 429, or a message containing "rate limit"/"quota"/"insufficient balance"), a context-length error, or a 404/model-not-found error (a stale or renamed model isn't going to fix itself mid-day), that provider is marked "exhausted" for the rest of the day.
3. **Fall back automatically** to the next provider in the affinity list on *any* failure, not just the signals above - those just also mark the provider exhausted so future requests skip straight past it instead of re-discovering the same failure.
4. **Reset daily.** "Exhausted" is keyed by date, so every provider gets a fresh chance each day with no manual reset needed.
5. **Track usage for visibility only** - call counts per provider per day are recorded and shown via `/api/status` and the Telegram `/status` command, purely so the founder can see what's happening, not to gate anything.

## Why this approach
The founder's instruction was "use as many free AIs as we can" with no specific numbers given. Guessing at limits would either be too conservative (wasting free capacity) or too generous (causing real failures Chain didn't expect). Reacting to what providers actually say is the only honest way to respect quotas nobody has given Chain in advance.
