# worklog.md — the *why*

Git history is the *what/list* (what changed, commit by commit). This file is the *why*: decisions, rationale, alternatives rejected, problems, and lessons. Link commit hashes; never paste diffs.

**Rule:** every sprint and every significant decision gets an entry here before the sprint is called done. Newest entries at the top.

## Entry template

```md
## YYYY-MM-DD — <Sprint N / Decision title>
- **Why:** problem/opportunity being addressed
- **Decision:** what we chose
- **Alternatives considered:** what we rejected and why
- **Outcome:** result, acceptance criteria met?
- **Commits:** `<short-hash>` <subject>, …
- **Lesson / follow-up:** anything to carry into the next sprint
```

## Open decisions (resolve in Sprint 0 unless noted)

| # | Decision | Options | Needed by |
|---|---|---|---|
| D1 | Language | **Tentative: TypeScript** — used extensively across other projects (TS 5.x/6.x); not installed globally, will be project-local in Sprint 0 | Sprint 0 scaffold |
| D2 | SQLite access | **Tentative: better-sqlite3** — used in Agents/Card-Game/AI-Playground/airadio/cognitive-gym (v12–13), incl. an Electron app; Drizzle has **never** been used (0 matches in `Projects/**/package.json`). Node 24 `node:sqlite` exists but is experimental — not recommended for Electron main | Sprint 0/1 |
| D3 | Styling | **Tentative: CSS Modules** (per preference; Tailwind v3/v4 experience exists in Card-Game/betsim/cognitive-gym if revisited) | Sprint 0 |
| D4 | License | e.g. MIT vs proprietary/all-rights-reserved | Before first public release |
| D5 | Test runner + lint/format | **Tentative: Vitest + ESLint + Prettier** — Vitest is the standard across other projects; typescript-eslint also used (betsim, AI-Playground, cognitive-gym). Nothing installed globally (`tsc`/`vitest`/`eslint`/`prettier` not on PATH) — all project-local in Sprint 0 | Sprint 0 |
| D6 | Folder naming | Architecture shows `money-os/` root; repo root is the project root — keep diagrams aspirational, code lives at repo root | Sprint 0 |
| D7 | Driver-in-loop automation scope (deferred) | Tentative: aids/guides/pre-fills with the user as driver/submitter; ToS safety judged per source. Full participation automation rejected for now (contradicts `architecture.md:13`). See entry below | Discuss before Sprint 3/4 scraper+UI work |

---

## 2026-12-14 — Environment inventory for D1–D5

- **Why:** Decisions D1–D5 should follow actual machine/experience, not guesses.
- **Findings:** Node `v24.14.1`, npm `11.11.0`. Globals: only `@opencode/cli`, `opencode-ai`, `openclaw`, `wscat`, `windows-build-tools` — **no** `tsc`, `tailwindcss`, `vitest`, `jest`, `eslint`, `prettier`, `drizzle-kit`, pnpm/yarn/bun on PATH. MM itself has no `package.json`/`node_modules` yet. Across `C:\Users\j\Projects\*\package.json`: TypeScript and Vitest are everywhere; better-sqlite3 in 5+ projects (incl. Electron); Tailwind in Card-Game/betsim/cognitive-gym; Drizzle in **none**. Node 24 built-in `node:sqlite` loads but warns experimental.
- **Decision (tentative, confirm at commit):** D1 TypeScript, D2 better-sqlite3, D3 CSS Modules, D5 Vitest + ESLint + Prettier — all installed project-locally in Sprint 0. Global installs avoided (pinned per-project deps are best practice anyway).
- **Outcome:** D1–D3, D5 marked tentative in the table above.
- **Commits:** `3045bc5` docs(worklog): record D1-D5 environment inventory
- **Lesson / follow-up:** "Have I used X" ≠ "X is installed globally" — check both; Sprint 0 installs locally regardless.

## 2026-12-14 — Automation scope discussion (deferred)

- **Why:** `readme.md` read as "no automation" (`readme.md:13`), understating the discovery automation already planned in `architecture.md` (browser automation, scheduler/background updates, notifications, automation assistants).
- **Decision:** Defer. Tentative direction is driver-in-loop assists — the app aids/guides/prepares, the user drives and submits. Whether a given assist is ToS-safe is judged **per source** when that source is added (Sprint 3+); nothing in this area is implemented in Sprint 0–2. No change to the `architecture.md:13` principle yet.
- **Alternatives considered:** Full participation automation (app claims/completes offers itself) — rejected for now: contradicts `architecture.md:13`, typically violates promo ToS, risks bans/forfeited rewards. Discovery-only automation (scheduled scraping/monitoring/scoring/alerts) remains uncontroversial and in scope regardless.
- **Outcome:** Discussion recorded (D7); `readme.md` wording tweak deferred until the D7 discussion concludes.
- **Commits:** `574cce3` docs: add README, agent rules, worklog and sprint roadmap
- **Lesson / follow-up:** Revisit before Sprint 3 scraper / Sprint 4 UI — bring per-source ToS notes for the first chosen source.

## 2026-12-14 — Sprint 0 planning: docs skeleton

- **Why:** Repo had only `architecture.md`. Needed the working system (README/agents/worklog/roadmap + sprint cycle) in place before code, so every sprint has a *why* record and a scoped definition of done.
- **Decision:** Create `readme.md`, `agents.md`, `worklog.md`, `sprint-roadmap.md`, `.gitignore`. Map architecture Phase 1 into Sprints 0–5. Defer `CHANGELOG.md`/`SECURITY.md`/ADR folder — folded into worklog/agents for now (see `agents.md`).
- **Alternatives considered:** Separate ADR + CONTRIBUTING + CHANGELOG files now — rejected as ceremony for a solo Phase 1; single worklog is easier to keep honest.
- **Outcome:** Docs created; no code scaffolded yet. Committing + pushing to `main` at close-out (2026-12-14).
- **Commits:** `574cce3` docs: add README, agent rules, worklog and sprint roadmap
- **Lesson / follow-up:** Resolve D1–D6 at Sprint 0 kickoff before scaffolding; architecture leaves them open on purpose.

## 2026-12-14 — Decisions recorded in architecture.md (pre-repo, for context)

_Summary so future-me doesn't re-litigate settled choices; full detail in `architecture.md`._

- **Local-first, SQLite, Electron + React + Node:** portable, zero-config, user owns data; no cloud/accounts.
- **Scoring v1** `reward / (time × difficulty)`, v2 later adds probability/risk. Keep scoring swappable without DB changes.
- **One standard Opportunity object** every source normalizes into; scrapers/UI decoupled.
- **Discovery/decision-support only** — never automate participation or bypass platform rules.
