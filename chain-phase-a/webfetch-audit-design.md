# Web-fetch / tool-use — design doc for K.shing's audit tool

**Status:** Locked 2026-07-11. Built against K.shing's own requirements doc
(`2026-07-10_kshing-webfetch-requirements.md`, Chain's Feed folder in
Drive) rather than a guess - K.shing already has a working reference
implementation (`audit.py`, tested against a real site: Jax Bar & Grill,
jaxbucerias.com). Implemented in `lib/webfetch.js` + `lib/audit.js`, wired
into WhatsApp and Telegram as `/audit <url>`.

## Problem

K.shing wants an audit tool: give Chain a URL, it fetches that page and
checks for a specific set of signals - prices, FAQ, schema markup, service
area, reviews - then returns a scorecard.

Chain couldn't do this before this change. Every one of the 10 workers
(`lib/workers/*.js`) is a pure text-completion LLM API - none of them make
an HTTP request to fetch a third party's webpage or parse HTML.

## Architecture (as built)

### 1. `lib/webfetch.js` - the HTTP fetch

Given a URL, fetches it safely and returns `{ finalUrl, status, html,
fetchedAt }`. No parsing here - that's `lib/audit.js`'s job.

- Rejects non-`http(s)` schemes outright.
- **SSRF guard, non-negotiable:** resolves the hostname via DNS and
  rejects private/reserved ranges (`10.0.0.0/8`, `172.16.0.0/12`,
  `192.168.0.0/16`, `127.0.0.0/8`, link-local incl. the cloud metadata
  address `169.254.169.254`, plus IPv6 loopback/link-local/ULA) before
  connecting. Checked on the original host **and every redirect hop** -
  redirects are followed manually (`redirect: "manual"`) specifically so
  each hop gets re-checked, since a malicious page could otherwise 302 to
  an internal address and bypass the check on the original URL alone.
- Caps response size (5MB, enforced while streaming - not just trusting
  `Content-Length`), redirect count (5), and request timeout (10s via
  `AbortController`).
- Rejects non-HTML `Content-Type` responses early.
- Public pages only - no login, no auth, no simulated session, per
  K.shing's spec.

### 2. `lib/audit.js` - signal extraction + scoring

Runs the fetched HTML through `cheerio`, gets plain text via `.text()`
(same as `audit.py`'s BeautifulSoup `.get_text()` approach), and checks
K.shing's exact 5 signals as **deterministic pattern/keyword matching -
no AI judgment call**. This was an explicit requirement, not a style
choice: K.shing's spec calls out that asking an LLM "does this page have
pricing?" is a summarization call it could get wrong or phrase
inconsistently, and wants the same reproducible rule-based logic
`audit.py` already runs standalone.

| Signal | Detection (bilingual, ES-primary per K.shing's target market) |
|---|---|
| **Pricing** | `$` + digit pattern, or keywords: precio, cotiza, tarifa, costo |
| **FAQ** | Keywords: preguntas frecuentes, faq |
| **Structured data** | Presence of `<script type="application/ld+json">` or any `itemtype=` microdata attribute |
| **Service area** | Keywords: zona de servicio, cobertura, colonias |
| **Reviews** | Keywords: reseña, testimonio, opiniones |

Business name for the scorecard is best-effort: `<title>`, falling back
to `og:site_name`, then a JSON-LD `name` field, then the bare hostname -
not specified in K.shing's doc, so this is Chain's own reasonable
inference, not a locked requirement.

### 3. Scorecard format (locked to K.shing's exact spec)

Structured data, not prose - it drops straight into K.shing's PDF
template:

```json
{
  "name": "Jax Bar & Grill",
  "url": "https://jaxbucerias.com/",
  "fetchedAt": "2026-07-11T00:00:00.000Z",
  "score": 60,
  "checks": {
    "pricing": true,
    "faq": false,
    "structuredData": true,
    "serviceArea": true,
    "reviews": false
  }
}
```

`score` is the percentage of the 5 checks that passed (equally weighted -
K.shing's spec is "count how many of the 5 checks passed, express as a
percentage," not a per-signal weighted score).

Chat replies (WhatsApp/Telegram) send this JSON back verbatim
(pretty-printed) rather than a human-rendered ✅/⚠️/❌ block - the
original draft assumed prose-for-humans, but K.shing's requirements doc
is explicit that the consumer is their own PDF pipeline, which needs to
parse this directly, not a chat-friendly summary.

### 4. Trigger mechanism (locked)

Explicit command: `/audit <url>` on both WhatsApp and Telegram. Bypasses
`extract.js`/`orchestrate.js` entirely - no LLM call, no
clarifying-question round trip, no risk of misfiring against the general
task pipeline.

### 5. Access scope (locked)

Open to any sender on any channel - not gated to K.shing specifically.

## Non-goals for v1 (locked)

- **No headless browser / JS rendering.** Plain HTML fetch only, per
  K.shing's spec and the founder's decision. Revisit only if K.shing's
  actual target sites turn out to be JS-heavy SPAs.
- **No multi-page crawl.** Audits exactly the one URL given.
- **No PDF/non-HTML content handling.**
- **No AI judgment pass.** Explicitly ruled out by K.shing, not just
  deferred - see the signal table above.

## Privacy / security

- SSRF protection (above) is the one non-negotiable regardless of
  anything else in this doc.
- Chain is making outbound requests to arbitrary third-party sites on
  any sender's say-so - a different trust boundary than an LLM call
  (which never leaves the AI provider's own infrastructure).
- Fetched HTML itself isn't sensitive (whatever's already public on the
  target page), but "someone asked Chain to audit *this* URL" is a small
  piece of information worth being aware of if audit history ever gets
  logged/stored - not a blocker, just a note for later.

## Cost

Zero LLM cost - regex + cheerio parsing is free, local compute. No
provider budget consumed by `/audit` at all.
