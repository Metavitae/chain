# Decision Log

Running record of decisions made across all projects.  
**Rule:** Append only. Never rewrite or delete past entries.  
**Format:** Date · Project · Decision · Why · What's next.

---

## 2026-07-02

### VoIP Platform — Pricing locked at v9 (FINAL)
**Decision:** Home plan removed from all three brands. No Home tier exists.  
**Why:** IS Document (Inversor Semilla) confirmed the tier was extraneous. One internet-over-VoIP plan per brand is cleaner and avoids customer confusion.  
**Final pricing:**
- El Diablito: Digital $150 MXN
- Esquiva: Digital $249 · Family $899 · Family+ $1,099 MXN
- Anchor: Digital $449 · Family $1,199 · Family+ $1,499 · Business $499/mo
**What's next:** Pricing does not change again until post-launch data warrants a review.

### VoIP Platform — Bauhaus+Solarpunk directive applied
**Decision:** Anchor's SIP-connected state (`body.is-online`) gets warm amber-to-gold gradient on `caller.html`. Esquiva's baseline grid (`--grid: 8px`) applied and confirmed consistent app-wide. El Diablito unchanged.  
**Why:** Each brand has a distinct visual soul. Directive enforces that souls are applied consistently in UI states, not just landing pages.  
**What's next:** El Diablito visual audit not yet scheduled.

### VoIP Platform — Brand rename complete
**Decision:** MyLine → Anchor (2026-06-29). Libre → Esquiva (2026-06-30, conflict with libretelecom.mx). El Diablito confirmed safe.  
**Why:** libretelecom.mx conflict created trademark risk for Libre brand. Esquiva is clear; domain `getesquiva.com` available.  
**What's next:** Nothing — renames are complete and confirmed clean in all files.

### VoIP Platform — El Diablito domain strategy
**Decision:** Target `eldiablito.mx` + `getdiablito.mx`. Do not pursue `eldiablito.com` (squatted since 2004, expires 2027).  
**Why:** RDAP verified 2026-07-01 and re-verified 2026-07-02. `.mx` domains are correct for MX primary market.  
**What's next:** Register both simultaneously when IS is signed.

### VoIP Platform — Reconnection engine shipped
**Decision:** All three apps include `reconnect.html` with full auto-reconnection flow for WhatsApp, banking apps, Uber, Signal, etc.  
**Why:** Number portability is the core value prop — reconnection must be automatic, not manual.  
**What's next:** Android manifest + native wrapper update pending (§9.4, `MYLINE_NUMBER` bridge). Requires Founder + Reconnector sign-off before adding to manifest.

### VoIP Platform — Founding date intentionally blank
**Decision:** `founding_date` field in `founder_db.html` and `financials.html` stays blank until IS is signed.  
**Why:** It is the royalty escalation clock anchor. INPC+4% annual step-up starts from this date. Setting it prematurely costs money.  
**What's next:** Set on day IS is signed, not before.

### Internal OS — 4 Claude Projects framework initialized
**Decision:** Project 4 (Internal Operating System) set up at `/home/metavitae/`. Structure: `knowledge/`, `skills/`, `projects/`, `CLAUDE.md`, `DECISION_LOG.md`.  
**Why:** Persistent context layer so every Claude session starts with full founder and project context, not a blank slate.  
**What's next:** Populate `knowledge/me/` further (voice, worldview). Add audience files per project as signal accumulates.

### Internal OS — Niche-worthiness filter as mandatory gate
**Decision:** Every new project idea runs against `knowledge/frameworks/niche-worthiness-filter.md` before real work starts. This is automatic, not optional.  
**Why:** The filter exists precisely to avoid building things that feel right in the moment but fail on leverage, scale, or ethics. If it only runs when someone remembers to ask, it doesn't function as a gate.  
**What's next:** VoIP platform scored ~4.1 (Asimov dimension pending architecture audit). Filter is the template now embedded in `projects/_template/README.md` and `skills/new-project.md`.

### Internal OS — NDA terms confirmed
**Decision:** Mike Earl NDA penalty: $1,000,000 MXN. Investment ask: $1,200,000 MXN (Option D).  
**Why:** Confirmed in IS document review.  
**What's next:** NDA → demo → IS document → Evaro synergy mention (month 2–3). Do not mention Evaro comparison proactively — let Mike raise it.

### VoIP Platform — Shared-module refactor (Asimov 3 → 4)
**Decision:** Extracted caller and reconnect engines into `shared/core-caller.js` and `shared/core-reconnect.js`. All six HTML files (3× caller.html, 3× reconnect.html) now import from shared. El Diablito index.html Phase 1 fix also included (PRICE_MXN constant, setLang unification).  
**Why:** Asimov (systems) dimension scored 3 because of real architectural divergence — El Diablito had hardcoded pricing, a different function name pattern, and three near-identical copies of the engine. Refactor done pre-launch because the runway existed and the debt was real.  
**What's next:** `sync-shared.sh` must run before any brand is deployed to production (multi-domain break). Twilio account rename pending before public launch.

### AI Board of Advisors — Rory Sutherland added as 8th member
**Decision:** Added Rory Sutherland (marketing/behavioral creative) to the Board roster in CLAUDE.md and as the 8th lens (Sutherland — perception) in the niche-worthiness filter.  
**Why:** Marketing/behavioral-creative was an underrepresented domain. The board expands when a critical domain is missing, not to add voices arbitrarily. Sutherland's core principle — perceived value often matters more than actual value; question the obvious framing before optimizing it — fills a real gap alongside the existing technical, systems, and ethical lenses.  
**What's next:** Score the Sutherland lens for VoIP Platform and any other already-evaluated niches. Update the niche-worthiness filter average denominator in evaluated entries as scores come in.

## 2026-07-03

### VoIP Platform — `libre-group-backup` populated with current code
**Decision:** Pushed the current local state of `Anchor/`, `Esquiva/`, `El-Diablito/`, and `shared/` (13 files — shared-module refactor, corrected El Diablito pricing, Home plan removed, reconnect/caller flows) to the private GitHub repo `libre-group-backup`. Local repo's default branch set to `main`, tracking `origin/main`.  
**Why:** A GitHub audit found `libre-group-backup` had been created but never populated (0 bytes, no commits) — it was not actually a backup of anything. Meanwhile the current, correct app code existed only on local disk with no cloud copy. The same audit found three orphaned pre-rename repos (`Myline`, `Libre`, `El-Diablito`) and two others (`Pitch`, `Agent`) publicly exposed on GitHub; all five were set to Private. Only the app/shared directories were committed — founder/financial/strategic files (`financials.html`, `founder_db.html`, `pitch_script.html`, `DECISION_LOG.md`, `BRIEFING.md`, `knowledge/`) were deliberately left untracked and local-only.  
**What's next:** Re-run `sync-shared.sh` before any production deploy (multi-domain path break). After any future brand rename or refactor, re-check `gh repo list Metavitae` for orphaned public repos and re-push to `libre-group-backup` to keep it current.

### VoIP Platform — El Diablito shared-module import confirmed in sync
**Decision:** Audited whether El Diablito's `caller.html`/`reconnect.html` import `shared/core-caller.js` and `shared/core-reconnect.js` the same way Anchor and Esquiva do. Confirmed: identical import path and position (`../shared/core-*.js`, rewritten by `sync-shared.sh` for prod), identical `window.BRAND`/`window.T` contract, and identical translation key sets. The only two differences — `langs: ['es','en']` (no `pt`) and `onlineClass: false` — are both pre-existing, documented brand-scope decisions (El Diablito is ES/EN-only per brand spec; `onlineClass` is explicitly "Anchor only" per `core-caller.js`'s own header comment and the 2026-07-02 Bauhaus+Solarpunk directive entry), not drift from the refactor.  
**Why:** The 2026-07-02 shared-module refactor entry noted El Diablito had the most architectural divergence pre-refactor (hardcoded pricing, different function names). Worth explicitly re-verifying post-refactor that it didn't fall out of sync with the other two brands, rather than assuming the refactor note covered it.  
**What's next:** None — confirmed in sync. No corrective action needed.

## 2026-07-04

### Consejero — New standalone project scaffolded
**Decision:** Created `projects/consejero/README.md` and wired it into `CLAUDE.md`'s project table. Consejero is a WhatsApp-native AI assistant for informal workers and micro-vendors in Mexico that answers customers and takes orders while quietly building the vendor's own portable track record as a side effect of normal use. Ran the niche-worthiness filter: average 4.1/8, no dimension below 2 — passes, but Sapolsky (behavior) scored only 3 since the pain point is unvalidated (no pilot vendor chosen, nothing built yet).  
**Why:** Matches the "new project" onboarding trigger in `skills/new-project.md`. Explicitly standalone — not a venture under Reconnector/Libre Group; shares only the founder's general build philosophy (near-zero budget, mobile-first, AI-assisted, founder anonymity, service before profit), not Libre Group's IS Document / launch gate. Knowledge/Skills/Feed for this project are held externally by Faro/One Ring — only distilled briefs flow into this OS, so no `knowledge/` subfolder was created.  
**What's next:** Fill five roles in priority order (tax/economics researcher, customer-answering agent, trust/anti-fraud designer, data-privacy researcher, vendor-adoption specialist). Open decisions: pilot vendor selection, WhatsApp Business API access/terms, anti-fraud design, MX data-privacy approach, and Consejero's own launch-gate definition. Re-run niche-worthiness filter once a pilot vendor is chosen and real usage data exists.
