# Conversation memory for WhatsApp/Telegram — design

**Status:** Approved, not yet built. Written up 2026-07-09 before implementation so the decisions are on record.

## Problem

Chain treats every WhatsApp/Telegram message as independent, with no memory of prior messages in the same conversation. Confirmed 2026-07-09: a WhatsApp follow-up ("How do we use this info to make it automatically through a site for our customers?") got answered as a brand-new unrelated request, because `extract()` had no visibility into what "this info" referred to.

This isn't channel-specific - no channel today feeds prior turns back into a request, including mobile. Mobile just happens to already have a stable per-sender key (`x-chain-uid`) it could reuse; it doesn't have working conversational memory either.

## Current state per channel

| Channel | Stable per-sender key? | Feeds history into the model? | Persists to `data/`? |
|---|---|---|---|
| Mobile | Yes - device `uid`, sent as `x-chain-uid` | No - `/api/orchestrate` never reads past history back into `extract()`/`orchestrate()` | Yes, via `store.addHistoryEntry` |
| Telegram | `msg.chat.id` exists, but `telegram-bot.js` never sends `x-chain-uid` - every Telegram user today writes to the same `"anonymous"` bucket in `store.json` | No | Yes, but cross-contaminated across all Telegram users (existing bug, fixed as a side effect of this work) |
| WhatsApp | `message.from` (phone number) | No | No - the webhook handler calls `extract`/`orchestrate` inline in `server.js`, bypassing `store` entirely |

## Decisions (locked in 2026-07-09)

- **Context window:** last 3-4 exchanges (6-8 turns) injected per request.
- **Session boundary:** 30-minute inactivity cutoff - if the gap since the conversation's last activity exceeds 30 minutes, treat the new message as a fresh conversation with no injected context, rather than reaching back into a thread the sender has likely forgotten about.
- **Storage:** a new, separate `data/conversations.json` - not folded into `store.json`'s existing per-uid `history`. `store.json` is display/preference memory the mobile user opted into by using the app; `conversations.json` is context memory about people who texted a phone number, with different (shorter, more automatic) retention expectations. Same `data/` directory pattern as `budget.json`/`store.json` - already gitignored, no new setup needed.
- **Manual reset command** (e.g. `/reset` or a "forget" keyword): deferred to a later version. Not in v1.
- **Scope:** DM-only for v1. Group chats are explicitly out of scope, not just deferred - `msg.chat.id` for a Telegram group is shared across everyone in it, so per-sender memory would silently become per-group memory, mixing different people's messages. This needs to be an explicit non-goal, not something that quietly breaks later.

## Design

### 1. Conversation key

Normalize to a prefixed id: `whatsapp:<phone>`, `telegram:<chatId>`, `mobile:<uid>`. Fixes the Telegram anonymous-bucket bug as a side effect - `telegram-bot.js` starts sending `x-chain-uid: telegram:${chatId}` on every request instead of no header at all.

### 2. Storage - `lib/conversation.js` + `data/conversations.json`

Mirrors `budget.js`'s load/save pattern (plain JSON file, no database).

```
{
  "whatsapp:5213221174070": {
    "updatedAt": "2026-07-10T03:16:20.317Z",
    "turns": [
      { "role": "user", "text": "...", "timestamp": "..." },
      { "role": "chain", "text": "...", "timestamp": "..." }
    ]
  }
}
```

- Cap stored turns per conversation higher than the injected window (e.g. last 12 turns / 6 exchanges stored, even though only 3-4 exchanges get injected into any single request) - gives room to tune the injected window later without a storage migration.
- `getRecentTurns(id, { maxTurns, maxAgeMinutes })` - returns `[]` if `now - updatedAt > maxAgeMinutes` (30), enforcing the session boundary.
- `appendTurn(id, role, text)` - appends, trims to the storage cap, updates `updatedAt`.
- Lazy inactivity purge on read, same shape as `budget.js`'s date-keyed reset - no cron job needed.

### 3. Injection point - `extract()` gains an optional second argument

```
extract(rawInput, { conversationContext })
```

System prompt gets a new paragraph: use the recent conversation to resolve references ("this", "it", "that") but extract only the *new* task, not a summary of the old ones. This is the actual fix for the 2026-07-09 failure.

### 4. Wiring - collapse the duplicated pipelines

`server.js` currently has two separate, duplicated pipelines: the `/api/orchestrate` route and the inline logic in the WhatsApp webhook handler. Collapse both into one shared helper - `runOrchestration(conversationId, rawInput)` - that does: look up recent turns -> extract with context -> orchestrate -> persist the new turns -> return. This closes the "WhatsApp never persists anything" gap for free and guarantees WhatsApp/Telegram/mobile all get identical behavior instead of three hand-maintained copies.

## Privacy / retention

- **This is a step up in sensitivity** from `budget.json` (aggregate counts) or even `store.json` (the founder's own device data) - `conversations.json` stores real message content from real third parties (customers/prospects texting a business number), keyed by their phone number, in plaintext on local disk. Covered by the existing `data/` `.gitignore` rule (won't leak into git), but unencrypted at rest.
- **Inactivity purge, not indefinite retention** - the 30-minute session-boundary read logic naturally means stale conversations stop being *used*, but stored turns should also be dropped outright after a longer window (e.g. 24-48h of silence) so the file doesn't grow forever with content that's no longer even eligible for injection. (Exact purge threshold not locked yet - can reuse or diverge from the 30-minute session boundary; worth revisiting at build time.)
- **Cost:** injecting context means more input tokens per extraction call - negligible at a 3-4-exchange window on the current free-tier models, but real, non-zero spend against quotas, not just storage.
- **No manual reset in v1** (deferred, see Decisions) - means a sender has no self-service way to make Chain "forget" mid-conversation until that ships. Acceptable given the 30-minute session boundary already limits how long anything lingers in practice.

## Non-goals for v1

- Group chat support (see Decisions - explicit non-goal, not a deferral).
- Manual reset/forget command (deferred).
- Cross-channel memory (e.g. a WhatsApp and Telegram conversation from the same person are never linked - each channel's key is independent).
