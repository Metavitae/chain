# Chain — Roadmap

## Front end
- **v1: Telegram** — shipped, working (`telegram-bot.js`). Chosen first for free/instant bot tokens (no business verification wait).
- **WhatsApp** — decided Jul 9 2026: pursued in parallel with Telegram, not deferred. Business portfolio "Noah One" created, test number claimed, access token generated, end-to-end test message confirmed delivered. Not yet wired into Chain's own code (that's a Chromebook session - needs `.env` + a WhatsApp adapter alongside `telegram-bot.js`).
- Both front ends will coexist permanently - no plan to drop either.

## Orchestrator (Phase B)
- Router, split/aggregate, and budget tracking: built and live-tested (Jul 8-9 2026).
- 9 free-tier AI workers wired: Mistral, DeepSeek, Gemini, ChatGPT, Claude, Groq, OpenRouter, HuggingFace, Cohere.
- See `budget-policy.md` for the fallback behavior when a provider is out of quota.

## Not yet started
- WhatsApp adapter in code (parallel to `telegram-bot.js`)
- Wiring WhatsApp test credentials into `.env`
- Business verification for WhatsApp (needed to lift the 5-recipient test limit and go to production numbers) - not started, no urgency yet since testing works fine under the test number
