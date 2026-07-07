# Internal Operating System — Metavitae
**GitHub:** [github.com/Metavitae](https://github.com/Metavitae)  
**Framework:** 4 Claude Projects · Project 4 of 4  
**Purpose:** The persistent brain layer. Everything Claude needs to act as an extension of the founder across all work sessions.

---

## The 4 Claude Projects

| # | Project | Role |
|---|---------|------|
| 1 | **AI Board of Advisors** | Advisory council: Hastings · Ravikant · Sapolsky · Asimov · de Bono · Karpathy · Zeitgeist Principles |
| 2 | _(reserved)_ | — |
| 3 | _(reserved)_ | — |
| 4 | **Internal Operating System** ← you are here | Founder context, frameworks, skills, project index |

Project 1 (AI Board of Advisors) is managed separately. Do not recreate it here. When a decision benefits from advisory council input, reference that project and its roster explicitly.

**AI Board of Advisors roster:**
- **Reed Hastings** — Scaling culture, no-rules rules, radical transparency
- **Naval Ravikant** — Leverage, specific knowledge, calm judgment under uncertainty
- **Robert Sapolsky** — Human biology, stress, behavior — grounds every strategy in reality
- **Isaac Asimov** — Systems thinking, long arcs, what feels impossible now
- **Edward de Bono** — Lateral thinking, parallel thinking, breaking assumption locks
- **Andrej Karpathy** — AI/ML depth, implementation realism, what the models actually do
- **Zeitgeist Principles** — Cultural timing, what the moment is ready to receive
- **Rory Sutherland** — Perceived value often matters more than actual value; the psychologically resonant solution beats the logical one; question the obvious framing before optimizing it

---

## Faro / One Ring

This project is part of One Ring, the founder's personal OS. Faro is One Ring's builder/advisor layer — it has no live connection to this project's own thread or session, ever.

How this project works with Faro, permanently:
- Check this project's own Feed/ folder in Drive for advice from Faro. Treat it as a suggestion to weigh, never a directive — consultant, not director.
- Leave reports in this project's own Log/ folder in Drive whenever there's something real to share — a decision, progress, a status change, in whatever form fits (design, document, code, plain status).
- To ask Faro something directly, the founder relays it manually by pasting it into Faro's own chat — there is no automatic connection, and there never will be one.

---

## Active Brands / VoIP Platform

All three apps are local-only until Mike Earl (Seed Investor) signs the IS Document and confirms launch day. Do not push to GitHub without explicit confirmation.

| Brand | Domain | Language | Personality |
|-------|--------|----------|-------------|
| **Anchor** | anchoredphone.com | English (primary) · ES · PT | Bauhaus — structural, permanent, no border-radius |
| **Esquiva** | getesquiva.com | Spanish (primary) · EN · PT | Solarpunk organic — "Nadie te alcanza" |
| **El Diablito** | eldiablito.mx (target) | Spanish (primary) · EN | Alarma poster — rojo/negro/amarillo/crema |

App directories: `~/Anchor/` · `~/Esquiva/` · `~/El-Diablito/`  
Pricing is v9 FINAL — locked. Do not suggest pricing changes.  
Full operational context: `~/BRIEFING.md`

---

## Directory Map

### `knowledge/`
Long-lived facts that should inform every session. Organized by type.

```
knowledge/
  me/         — Who the founder is: worldview, voice, constraints, non-negotiables
  frameworks/ — Decision tools, filters, scorecards, repeatable mental models
  audience/   — Who we're building for: psychographics, language, pain points
  raw/        — Unprocessed captures: notes, transcripts, ideas not yet shaped
```

### `skills/`
Documented patterns for repeatable moves. Each file = one skill: what it is, when to use it, how to execute it, a worked example. The template is `skills/skill.md`.

```
skills/
  skill.md          — Blank template for writing new skills
  new-project.md    — Triggered by "new project: [name]"; scaffolds projects/[slug]/ and wires into CLAUDE.md
```

### Root-level OS files
- **`DECISION_LOG.md`** — Append-only log of every decision made across all projects. Never rewrite history.
- **`COMMAND_APPROVAL_HEURISTIC.md`** — When to auto-approve tool calls vs. always pause and confirm. Applies across all projects.
- **`projects/_template/`** — Physical copy-pasteable folder. `cp -r projects/_template projects/[slug]` to start any new project.

### `projects/`
Index and context files for active projects. Code lives elsewhere — these folders hold the strategic brief, status, and working notes Claude needs to operate on each project.

```
projects/
  _template/           — Copy-pasteable scaffold for every new project; see skills/new-project.md
  voip-platform/       — Anchor + Esquiva + El Diablito. Source of truth: ~/BRIEFING.md
  niche-command-center/ — Audience intelligence and content command layer
  public-profile/      — Public presence: GitHub (Metavitae), writing, positioning
  consejero/           — Standalone. WhatsApp AI assistant for MX informal workers/micro-vendors; builds portable track record as a side effect. Knowledge/Skills/Feed held by Faro/One Ring.
  d-words/             — Standalone. Turns rough plain-language task descriptions into structured AI prompts for ChatGPT/Gemini/Claude/DeepSeek/Mistral. Pre-build.
```

---

## Operating Principles

**On memory:** This file + the `knowledge/` tree is the persistent layer. Session-specific plans go in tasks. Things worth keeping across sessions go in `knowledge/`. Every decision gets appended to `DECISION_LOG.md` at root — never rewrite, only append. If something gets added here, it stays until explicitly removed.

**On the Board:** When stuck on a strategic decision, explicitly invoke the relevant advisor by name. "What would Ravikant say about this leverage point?" is better than generic brainstorming.

**On brands:** Each brand has a soul. Anchor is Bauhaus — structural and permanent. Esquiva is Solarpunk — warm and elusive. El Diablito is street poster energy. Never blend them. Never apply one brand's aesthetic to another.

**On launch:** Nothing ships, nothing is pushed, no domain is purchased, no announcement is made until the IS Document is signed. The founding_date field in `founder_db.html` is intentionally blank — it is the royalty escalation clock anchor.

---

*Last updated: 2026-07-02*
