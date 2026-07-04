# Project: Consejero
**Slug:** `consejero`
**Status:** Pilot stage — nothing built, no pilot vendor chosen yet
**Created:** 2026-07-04
**Purpose:** A WhatsApp-native AI assistant for informal workers and micro-vendors (Mexico-first) that answers customers and takes orders, while quietly building the vendor's own portable track record as a side effect of normal use.

---

## What this is
Consejero answers customers and handles day-to-day requests for informal workers and micro-vendors over WhatsApp — the channel they already use. As a side effect of that normal use, it builds a portable record of the vendor's reliability (response times, order volume, repeat customers) that the vendor owns and can carry anywhere.

Mission: People doing real, reliable work shouldn't have to be invisible to prove it.

**Standalone project** — not a venture under Reconnector/Libre Group. Shares only the founder's build philosophy: near-zero budget, mobile-first, AI-assisted, founder anonymity, service before profit, self-funding over dependent. Does not share Libre Group's IS Document / launch gate.

## Niche-worthiness score
Scored 2026-07-04, first pass, based on brief only — no pilot data yet.

| Lens | Score | Notes |
|------|-------|-------|
| Hastings (scale) | 4 | WhatsApp Business API is common infra across vendors; marginal cost per vendor is low, though per-vendor setup (catalog, tone) adds some linear cost |
| Ravikant (leverage) | 4 | The portable track record is a compounding asset (a reputation layer informal workers currently can't build) — real leverage beyond the immediate messaging utility, not just a chatbot subscription |
| Sapolsky (behavior) | 3 | Pain point (invisibility, no proof of reliability) is plausible and widely cited for informal-sector workers, but unvalidated here — no pilot vendor yet, no direct evidence in hand |
| Asimov (systems) | 4 | Five distinct roles identified (tax, agent, trust, privacy, adoption) shows real systems thinking rather than a one-off bot |
| de Bono (lateral) | 5 | The reputation record is a side effect of solving today's problem (answering customers), not a separate ask — most reputation/credit-scoring products require active, separate participation |
| Karpathy (AI-native) | 5 | Core product is squarely an LLM conversational agent over WhatsApp; automation compresses build and ops time significantly |
| Zeitgeist (ethics) | 4 | Serves an underserved population humanely; anti-fraud/trust design is called out as a day-one requirement rather than an afterthought |
| Sutherland (perception) | 4 | Strong dual framing: sold as "handles your customers today," delivered as "owns your reputation tomorrow" — the psychological hook and the real product align |

**Average:** 4.1 / 8 · **Threshold:** ≥ 3.5, no dimension below 2 · **Pass:** ✅ (first pass — re-score once a pilot vendor is chosen and real usage data exists, especially the Sapolsky dimension)

## Key constraints
- Budget: near-zero
- Time: no deadline set — pilot stage
- Team: solo founder + AI-assisted roles (see below)
- Dependencies: pilot vendor not yet chosen; WhatsApp Business API access/terms not yet confirmed
- Launch gate: not yet defined (standalone from Libre Group's IS-document gate)

## Five roles this project needs to fill (priority order)
1. Economics/tax researcher — Mexican informal-sector tax rules
2. Customer-answering agent — the actual vendor-facing product
3. Trust/anti-fraud designer — prevents fake vouches from day one
4. Data-privacy researcher — Mexico's data law + WhatsApp API terms
5. Vendor-adoption specialist — solves "will they actually use it"

## Audience
Informal workers and micro-vendors in Mexico who transact over WhatsApp and currently have no portable proof of reliability. Meaningfully different from the VoIP platform's audience (carrier-locked phone users).
Audience file: ⬜ pending — `knowledge/audience/consejero.md` not yet created; hold until real pilot signal exists.

## Knowledge / Skills / Feed
Held externally by **Faro/One Ring** — distilled briefs only flow into this OS; no raw material duplicated here.

## Open decisions
- [ ] Pilot vendor selection
- [ ] WhatsApp Business API access path and terms review
- [ ] Anti-fraud / anti-fake-vouch mechanism design
- [ ] Data-privacy approach under Mexican data law
- [ ] Launch gate definition (this project has no IS Document — needs its own equivalent or explicit decision that none is required)

## Decisions made
_None yet — see DECISION_LOG.md for future entries._
