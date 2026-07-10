# Chain — Roadmap

## Front end
- **v1: Telegram** — shipped, working (`telegram-bot.js`). Chosen first for free/instant bot tokens (no business verification wait).
- **WhatsApp** — decided Jul 9 2026: pursued in parallel with Telegram, not deferred. Business portfolio "Noah One" created, test number claimed, access token generated, end-to-end test message confirmed delivered. Wired into Chain's own code (`lib/whatsapp.js` + webhook routes in `server.js`) and `.env`, Jul 9 2026. Full round trip (inbound message → ack → orchestrated reply, via ngrok tunnel) confirmed working live Jul 9 2026 - real message in, Cloudflare-routed reply out in ~6s.
- Both front ends will coexist permanently - no plan to drop either.

## Orchestrator (Phase B)
- Router, split/aggregate, and budget tracking: built and live-tested (Jul 8-9 2026).
- 10 free-tier AI workers wired: Mistral, Gemini, ChatGPT, Claude, Groq, OpenRouter, HuggingFace, Cohere, Cerebras, Cloudflare. (DeepSeek intentionally excluded - one-time prepaid credit trial, not a recurring free tier; doesn't fit Chain's free-tier-only goal.)
- See `budget-policy.md` for the fallback behavior when a provider is out of quota.

## Not yet started
- Business verification for WhatsApp (needed to lift the 5-recipient test limit and go to production numbers) - not started, no urgency yet since testing works fine under the test number
