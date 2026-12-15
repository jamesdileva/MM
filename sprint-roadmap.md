# sprint-roadmap.md — plan, scope, and Definition of Done

Maps `architecture.md` Phase 1 (Foundation) into sprints. Phases 2–7 stay as a parking lot until Phase 1 ships — detail is added only when a phase becomes active.

## Per-sprint cycle (always)

```text
1. PLAN + SCOPE      update this file (goal, in/out, acceptance criteria) + worklog.md *why* entry
2. IMPLEMENT + TEST  small Conventional Commits; run sprint tests; verify locally
3. COMMIT + PUSH     worklog outcome + commit hashes, clean tree, push origin/main
```

`worklog.md` = why · git log = what/list. A sprint is not done until both exist.

## Definition of Ready (before IMPLEMENT)

- [ ] Goal stated in one sentence; ties to an architecture module/phase
- [ ] In-scope / out-of-scope lists written below
- [ ] Acceptance criteria written (testable, not vague)
- [ ] Open decisions affecting this sprint resolved or explicitly deferred in `worklog.md`
- [ ] Risks/unknowns noted

## Definition of Done (before COMMIT + PUSH)

- [ ] All acceptance criteria met and demonstrated by tests/output
- [ ] Tests pass offline (`no live network in tests`); lint/format clean if tooling exists
- [ ] Docs updated in same commit(s): README if user-visible, this roadmap if scope changed
- [ ] `worklog.md` entry: why, decision, outcome, commit hashes, lesson/follow-up
- [ ] `git status` clean; committed with Conventional Commits; pushed

---

## Sprint 0 — Foundation decisions + scaffold
**Goal:** Runnable empty Electron + React + Node app shell with SQLite wired up, tooling decided, nothing user-facing yet.
**Why:** Every later sprint builds on the shell; resolving D1–D6 now prevents rewiring later.

- **In:** Resolve worklog decisions D1 (TS?), D2 (Drizzle vs better-sqlite3), D3 (CSS Modules vs Tailwind), D5 (test/lint/format); scaffold `electron/`, `renderer/`, `backend/`, `shared/` per architecture; Electron security defaults; `.gitignore`, `.editorconfig`; "hello world" dashboard renders; empty SQLite DB created on launch.
- **Out:** Any opportunity/scraper/scoring logic; packaging/installer.
- **Acceptance:** `npm install && npm start` (documented in README) launches app; DB file created locally and gitignored; unit test + smoke render test pass; decisions D1–D6 recorded in worklog.
- **Status:** ✅ Done 2026-12-14 — launched and verified (window + SQLite DB created in `%APPDATA%\money-os`). Caveat: after a fresh `npm install`, run `npm run rebuild:electron` once before `npm start` (better-sqlite3 ABI: Node ≠ Electron); run Node-side tests **before** that rebuild, or restore with `npm run rebuild:node`.

## Sprint 1 — Opportunity model, DB, normalization, seed data
**Goal:** Standard Opportunity object persisted in SQLite; manual seed data flows in normalized.
- **In:** `shared/` Opportunity type (single source); `opportunities` table + migrations (schema per architecture); normalization function; seed/manual loader; dedup by URL/title+source (basic); repo/service layer in `backend/`.
- **Out:** Scrapers, scoring, UI beyond a raw list check.
- **Acceptance:** Seed data loads, duplicates-on-reload are not re-inserted; normalization unit tests cover missing/partial fields; DB tests use a temp SQLite file; no schema knowledge leaks into renderer.
- **Status:** ✅ Done 2026-12-14 — dedup is dual-key (normalized URL **or** source+title); migrations tracked in `_migrations` table (Sprint 0 DBs already have meta v1, so schema version alone can't gate them). Raw seed list shown via IPC as the end-to-end check; real UI is Sprint 4. Verified: 24 tests green, Electron launch seeded 8 rows into the Sprint 0 DB (migration applied), reloads insert 0.

## Sprint 2 — Opportunity Engine + Scoring v1 + search/filter logic
**Goal:** Backend can load, score, filter, sort opportunities — UI-independent.
- **In:** Opportunity Engine (load/update/status: open·completed·ignored·favorite); Scoring v1 `reward / (time × difficulty)` with zero-guards; search/filter service (category, reward, time, difficulty, risk, country, expiration, keyword, source, status).
- **Out:** UI; scoring v2; persistence of scores if recompute-on-read is chosen (note choice in worklog).
- **Acceptance:** Scoring + filter unit tests (incl. zero/edge values); querying with combined filters returns expected sets; status transitions persist.
- **Status:** ✅ Done 2026-12-14 — scoring decision implemented as planned (compute on read, `rescoreAll` changed-only snapshots, unspecified `0` excluded by bounds). Verified: 37 tests green; Electron launch renders the DOM (CDP-checked) and logs `8 scored, 0 unscored, 8 updated`. Blank-window fix shipped at kickoff (`80ae62c`).

## Sprint 3 — Scraper Engine v1 + manual refresh
**Goal:** One real public source scraped end-to-end into normalized, deduplicated storage.
- **In:** Scraper interface (new scraper ≠ UI/DB changes); **pilot = Federal Register API/RSS agency-filtered (IRS/Treasury), allowlisted after live robots/ToS verification per worklog D7 protocol** (robots parsing+cache, honest UA, rate-limit ≥ crawl-delay, conditional GET, stop-on-403/429, public GET only); RSS/API fixture parser path; error handling + `scraper_logs` (future table — add now only if trivial, else log to console + worklog); Manual Refresh trigger (scheduler Phase 1 = manual only). Note: FR docs often have unspecified reward — score stays null, never invented.
- **Out:** Headless browser; 10+ sources (that's Phase 2); background/hourly scheduling.
- **Acceptance:** Fixture-based parser tests (saved HTML/feed → expected Opportunities); live run is manual-only and idempotent (re-run inserts 0 dupes); failures surface visibly, never crash the app.
- **Status:** ✅ Done 2026-12-14 — polite layer (robots parser/cache fail-closed, per-host rate limit, conditional GET, typed 403/429 errors), Federal Register IRS source (20 newest docs), sequential runner + `scraper_logs` (migration v2), manual-refresh button + rescore-on-refresh. Live-verified via CDP: first click hit a transient HTTP 503 (surfaced in UI, logged, no crash), second succeeded; dedup corrected to URL-primary (migration v3) after live evidence showed distinct documents sharing generic titles — recovered 2 dropped docs; repeat refresh inserts 0. 59 tests green, all offline fixtures.
- **Review note (D7):** FederalRegister.gov terms/API docs: no key required; no official logos/seals in republication — we link out and summarize in our own words.

## Sprint 4 — Dashboard UI + status tracking
**Goal:** User can browse today's best, search/filter, open details, and mark status.
- **In:** Dashboard (Today's Best, Highest Reward, Quickest Money, Expiring Soon, Recently Added, Completed, stats); Opportunity Card (title, reward, difficulty, time, score, category, source, expiration; Open/Completed/Ignore/Favorite); Details Panel; filters wired to Sprint 2 service via preload IPC; dark mode default.
- **Out:** Settings page; charts/analytics (Phase 3); notifications.
- **Acceptance:** Smoke tests per page; filters/sort/status work end-to-end through IPC; renderer has no direct DB/Node access (security checklist in `agents.md`).
- **Status:** ✅ Done 2026-12-14 — single-page dashboard shipped as planned. Verified: 78 tests green (format/selectors units, card, dashboard flows with mock bridge); Electron CDP check over the real DB rendered sections/stats/filters (28 open, 8 scored, $593 potential) and round-tripped Favorite→Reopen through the details panel. Official links open externally (https only); renderer has no DB/Node access.

## Sprint 5 — Settings + Phase 1 hardening/release
**Goal:** Phase 1 is usable daily and tagged.
- **In:** Settings (theme, country, currency, scraper frequency placeholder, DB backup/export, import/export); backup = copy/export SQLite file; README quickstart finalized; full test pass; tag `v0.1.0` (Phase 1).
- **Out:** Notifications, background scheduler, personalized scoring (Phase 2/3).
- **Acceptance:** Export→import round-trip preserves data; backup file restores; all prior sprint tests still pass; worklog Phase 1 retrospective written.
- **Status:** Active (2026-12-14) — settings in a `settings` table (migration v4), theme actually applied (dark/light CSS variables), currency threaded into reward formatting, country persisted as preference, frequency persisted as Phase-2 placeholder (manual refresh only). Backup via `VACUUM INTO`, JSON export/import via native dialogs; `npm audit fix` (non-force) attempted and re-verified before tagging.

---

## Parking lot (do not scope until Phase 1 ships)

| Phase (architecture.md) | Contents | Trigger to plan |
|---|---|---|
| Phase 2 — Additional sources | 10+ scrapers, notifications, background updates, dedup v2, better scoring, import/export polish | After v0.1.0 |
| Phase 3 — Intelligence | Recommendations, personalized scoring, historical analytics, trends, estimated hourly value | After Phase 2 stable |
| Phase 4 — Content Engine | Trend discovery, topic clustering, SEO/YouTube/short-form ideas | Explicit go-ahead |
| Phase 5 — Marketplace Intelligence | Price monitoring, arbitrage, inventory alerts, profit calculator | Explicit go-ahead |
| Phase 6 — Investment Research | News aggregation, dividends, economic calendar, watchlists (not trading) | Explicit go-ahead |
| Phase 7 — Money OS | Unified dashboard, income tracking, learning center, knowledge graph, AI recommendations | Explicit go-ahead |

Rule: a parking-lot item becomes a sprint only by amending this file + a `worklog.md` *why* entry first.
