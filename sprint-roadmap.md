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
- **Status:** ✅ Done 2026-12-14 — settings + backup/export/import shipped as planned and CDP-verified (theme light→dark persisted, schema v4). `npm audit fix` (non-force) changed nothing: residual 6 vulns are dev/build tooling needing breaking majors (Vitest 5, Electron 45) — deferred to Phase 2 kickoff, documented in worklog. **Phase 1 complete — tagged `v0.1.0`.**

---

## Phase 2 — Additional sources (planned 2026-12-14, after v0.1.0)

Ordering rationale: platform upgrades + scheduler first (Electron 37 audit debt; every later source/UX item touches main-process scheduling), sources in waves behind the D7 gate, scoring/dedup v2 only once richer data exists to score. Global Phase 2 rules inherited from D7: allowlist only, robots+ToS review recorded per source in worklog before enabling, fixture tests (never live in tests), manual-or-scheduled public GETs only, user always executes participation.

## Sprint 6 — Dependency upgrades + scheduler foundation
**Goal:** Supported Electron/Vitest majors, audit residual cleared or consciously re-baselined; background refresh behind the existing frequency setting.
- **In:** Timeboxed spike then upgrade Electron 37 → latest stable and Vitest 3 → 5 (add `@vitest/environment-jsdom` or successor if v5 requires it; verify `@electron/rebuild` + better-sqlite3 ABI pair, sandboxed-preload/dialog/shell behavior); source registry refactor (`backend/scrapers/registry.ts`: id/name/homepage/factory + per-source enabled setting, default enabled for existing FR); scheduler service (pure next-run/due calculation from frequency + last finished run in `scraper_logs`; main-process timer; run-on-launch-if-due; no overlapping runs; manual = no timer, default stays manual).
- **Out:** New sources; notifications (Sprint 7); packaging/installer.
- **Acceptance:** All tests/typecheck/lint/build green on new majors; CDP launch + manual refresh still work; scheduler unit tests (manual never due, hourly due after 61 min, daily, overlap guard, disabled source skipped, last-run from logs); `npm audit` residual each item fixed or documented with rationale (no silent carry-over).
- **Status:** ✅ Done 2026-12-14 — Vitest 5.1.2 and Electron 45.7.0 (@electron/rebuild 4.2.1, better-sqlite3 13.2.0) upgraded in separate verified commits; 98 tests green; CDP launch/manual-refresh verified on Electron 45. Audit 6→1: residual `tar` is dev-only transitive via @electron/rebuild→node-gyp (non-force fix cannot move it). Registry + per-source enable setting + scheduler (manual default, run-on-launch-if-due, shared manual/scheduled path, settings-change reschedule) shipped with unit tests; manual mode confirmed no auto-run at startup. Parked for Sprint 8/9 discussion: **free-games sources (Epic/Steam)** — each needs its own D7 review.

## Sprint 7 — Notifications & expiry alerts
**Goal:** User learns about new high-value items and imminent expirations without opening the app.
- **In:** Pure alert-selection service (new scored insertions from a run; open items expiring ≤7 days); Electron `Notification` in main (click focuses window); settings toggles (notifications on/off; threshold fixed 7d in v1); `notifications_log` (migration) to dedupe repeated alerts; alerts fire after scheduled *and* manual refreshes.
- **Out:** Email/push/cloud (local-first excludes them); per-item alert customization.
- **Acceptance:** Unit tests for selection + dedupe (unchanged refresh ⇒ no repeat alerts); toggle off ⇒ zero notifications; CDP run shows log lines (OS toast itself is best-effort observed).
- **Status:** ✅ Done 2026-12-14 — selection/dedupe/toggle unit-tested (unchanged refresh ⇒ silent, toggle-off claims nothing); Electron CDP on the real DB: schema v5 migrated, both manual refreshes logged `notifications: 0 sent` with the toggle rendered. Display path (claim → callback) covered by tests; no toast expected on unchanged data.

## Sprint 8 — Source wave 1: government / utility / official (3–4 sources)
**Status:** ✅ Done 2026-12-14 — 5 live sources (FR, USA.gov ×3 pages, IRS credits ×3, Energy.gov 24 appliances, EnergyStar landing). Live CDP run: all sources fetched/inserted idempotently (second run all-duplicates); Energy.gov initially yielded 1 item until the USWDS-accordion structure was parsed (`1c8ade7`), then 24/24. DB verified: 60 opportunities (8 seed, 20 FR, 3 USA, 3 IRS, 25 Energy.gov incl. 1 pre-fix generic item, 1 EnergyStar). Settlement sites deferred to Sprint 9. Cheerio audit note: +4 moderate `css-what` advisories (hardcoded selectors only) — total audit 5 (4 moderate + tar high).
**Goal:** First expansion beyond Federal Register, all HTML/RSS/API public sources.
- **In:** HTML parser decision spike (cheerio vs node-html-parser — main-process only, fixture-tested); candidates each behind a D7 review entry: EnergyStar curated rebate pages (robots allows content; `/search/` disallowed — curated URLs only), USA.gov benefits pages (honor `Crawl-delay: 10`), IRS specific credits pages (public pages only, no search), official class-action settlement notice sites (per-domain review). PoliteHttpClient already handles text; parser fixtures are saved HTML.
- **Out:** Search crawling; login-gated or application flows; aggregator scraping where a primary source exists.
- **Acceptance:** Per source: robots+ToS note in worklog, fixture parser tests, live **manual** run idempotent, kill-switchable; ≥5 live sources total incl. Federal Register; one source failing never blocks others.

## Sprint 9 — Source wave 2: explicitly-allowed commercial sources (to ≥10 total)
**Status:** ✅ Done 2026-12-14 — 10 live definitions verified in one CDP manual refresh: Treasury +16 (4 overlap-deduped), CFPB RSS 25, IRS newsroom 10, Steam specials 10, class actions 2; all prior sources idempotent duplicates. DB: 123 opportunities. First Steam fetch fired 9 expiry alerts (all specials expire within days) — deduped, but a digest/batching mode is a Sprint 10/11 follow-up. **Epic deferred** (403 + undocumented backend fails the strict gate).
**Goal:** Reach 10+ allowlisted live scrapers (architecture Phase 2 target) without lowering the gate.
- **In:** Candidates only where ToS/robots **clearly** allow automated collection of public pages or an official RSS/API exists: manufacturer/retailer rebate centers, cashback portals' public offer surfaces, survey panels' official feeds, state/utility rebate program pages. Stricter gate than wave 1: worklog note quotes the allowing clause; anti-automation clause ⇒ skip, no exceptions.
- **Out:** Any source needing accounts, cookies, captcha-solving, or evasion of any kind (D7 red list unchanged).
- **Acceptance:** Same per-source bar as Sprint 8; count only live-verified enabled sources toward 10; sources ship disabled until their review entry is written.

## Sprint 10 — Scoring v2 + dedup v2 + personalization basics
**Status:** ✅ Done 2026-12-14 — v2 scoring (category priors, risk denominator, v1 fallback), tracking-param URL canonicalization, fuzzy-title flagging (no auto-drop), country tiebreak. Verified: 123 tests; live rescore updated exactly the 8 seed scores (card offer 7.50→6.75). Follow-up: stats "potential reward" now sums mutually-exclusive Energy.gov caps ($62k headline) — relabel/cap in Sprint 11.
**Goal:** Ranking uses probability/risk and the user's country preference; dedup survives tracking-param URLs and near-duplicate titles.
- **In:** Scoring v2 per architecture: `(reward × probability) / (time × difficulty × risk)` — probability source decided in-sprint (category prior and/or user-editable; unspecified risk falls back to v1 instead of scoring null); repeatability/expiry-urgency modifiers only if simple and documented; country preference as documented sort/score tiebreak. Dedup v2: strip tracking params (`utm_*`, `fbclid`, `gclid`) in URL normalization; fuzzy title similarity detection (conservative threshold, false-positive fixtures incl. FR generic titles) flagging/auto-dropping only exact canonical matches.
- **Out:** ML/personalized recommendations (Phase 3); historical-completion learning loop unless trivially safe.
- **Acceptance:** Scoring unit tests incl. v1-vs-v2 comparison table recorded in worklog; rescore migrates existing scores predictably; dedup fixtures prove distinct-documents-survive and tracking-variants-merge; all prior tests green.

## Sprint 11 — Phase 2 release (v0.2.0)
**Status:** ✅ Done 2026-12-14 — MIT licensed (D4 resolved); Sources panel (toggles/last-run/scheduler line) CDP-verified incl. persisted toggle round-trip; settings ride along in JSON export/import (replace-mode rejected as unsafe); stats relabeled to stated-caps wording; electron-builder `--dir` spike succeeded and was adopted (`npm run dist:dir`, unpacked exe smoke-launched; installer/nsis + signing deferred). **Phase 2 complete — tagged `v0.2.0`.**
**Goal:** Phase 2 usable daily and tagged.
- **In:** Per-source enable toggles + last-run status (from `scraper_logs`) in UI; scheduler status/next-run display; import/export polish (decide: settings export and/or replace-mode import); license decision point (D4); packaging spike (electron-builder evaluation — decision recorded, installer only if trivial); full regression + CDP matrix (refresh, schedule, notifications, settings, backup/import); README Phase 2 docs; tag `v0.2.0`.
- **Out:** Phase 3 intelligence features.
- **Acceptance:** All prior acceptance criteria still pass on final majors; upgrade/audit state documented; worklog Phase 2 retrospective written.

---

## Phase 3 — Intelligence (planned 2026-12-14, after v0.2.0)

Local-first intelligence only: deterministic rules over the user's own data (no ML services, no cloud, no telemetry). Diagnostics before recommendations: personalization you control (per-item probability you set), then history you can audit, then recommendations you can explain.

## Sprint 12 — Personalized scoring + estimated hourly value
**Goal:** The user can override payout probability per opportunity; every scored item shows expected $/hour.
- **In:** `probability` column (migration v6, nullable = category prior); normalizer preserves raw probability (0..1, percents >1 divided by 100, invalid → null); scoring precedence override > category prior; `expectedHourlyValue` in shared scoring; engine `setOpportunityProbability` (validated) + IPC; DetailsPanel probability select (Auto/25/50/75/90/100%); hourly row in details + avg-hourly stat.
- **Out:** Learned priors from history (Sprint 13 data first); preferred-category boosts.
- **Acceptance:** Scoring tests for override precedence + hourly; repository round-trip; migration applies on existing DBs; UI test: selecting 25% persists via bridge; CDP spot-check score changes.
- **Status:** ✅ Done 2026-12-14 — probability column (v6), shared scoring with override precedence, hourly value on cards/details/stats, DetailsPanel editor. Verified: 132 tests; CDP live edit moved bank-bonus score 2.83→0.83 at 25% and Auto restored 2.83.

## Sprint 13 — Historical analytics + category insights
**Status:** ✅ Done 2026-12-14 — history (v7) + on-read analytics + CSS-bar panel shipped; unit tests incl. empty DB; live DB migrated.
**Goal:** See your own funnel: by category/source/status, completion, reward pipeline, freshness.
- **In:** `status_history` tracking (migration v7; repo writes transitions, including from seed/import) so completion/time-to-complete are real; analytics service (counts, reward sums, avg score/hourly by category, completion rate, items added per week ×8, expiring pipeline); IPC + dashboard Analytics section with CSS-bar category breakdown (no chart lib).
- **Out:** Cross-user benchmarking (impossible local-first); predictive ML.
- **Acceptance:** Analytics unit tests on seeded histories (incl. empty DB); CDP renders analytics over the real 124-item DB.

## Sprint 14 — Recommendations + trend detection
**Status:** ✅ Done 2026-12-14 — rule-stack recommendations with reasons, category trends, dismiss-only duplicate review; unit + UI tests green.
**Goal:** A "Recommended for you" surface where every suggestion explains itself.
- **In:** Deterministic recommendation rules over personalized scores (top scored open, expiring ≤7d, quick wins by hourly value, categories user completes historically, preferred-country matches) with reason strings; trend buckets (new items last 7d vs prior 7d by category/source); possible-duplicate review surfacing from Sprint 10 flags (list + dismiss; merge only if trivially safe).
- **Out:** Opaque ranking; auto-actions on recommendations.
- **Acceptance:** Recommendation/trend unit tests (incl. empty/fresh DB); UI renders reasons; CDP check.

## Sprint 15 — Phase 3 release (v0.3.0)
**Goal:** Intelligence is usable daily and tagged.
- **In:** Notification digest/batching (from Sprint 9 burst lesson); installer (nsis) attempt with signing decision recorded; audit-major revisit (electron-builder transitives); full regression + CDP matrix; README Phase 3 docs; Phase 3 retrospective; tag `v0.3.0`.
- **Out:** Content Engine / Marketplace / Investment phases.
- **Acceptance:** All prior criteria pass; digest proven deduped in tests; tag pushed.
- **Status:** ✅ Done 2026-12-15 — audit revisited (16 residual, build-time/transitive only, documented), installer rebuilt at 0.7.0, final CDP matrix green (assistant ask, 13-source refresh, market snapshots, 155 items). **Phase 7 complete — tagged `v0.7.0`. All architecture phases (1–7) now shipped.**
- **Status:** ✅ Done 2026-12-15 — full regression (181 tests), CDP matrix over 154 live items (all panels, 13 sources idempotent/new news inserted, market snapshots recorded), installer rebuilt at 0.6.0, audit residual 16 documented. **Phase 6 complete — tagged `v0.6.0`.**
- **Status:** ✅ Done 2026-12-14 — digest shipped (burst ⇒ one toast, fingerprints still claimed individually); NSIS installer builds unsigned (`Money OS Setup 0.3.0.exe`, 364.7 MB; not executed on dev machine); final audit: 142 tests, IPC surface reviewed, zero TODO/FIXME, audit residual 16 documented. **Phase 3 complete — tagged `v0.3.0`.**

---

## Phase 4 — Content Engine (planned 2026-12-15, after v0.3.0)

Local-first content intelligence: content topics ride the existing Opportunity pipeline (scoring, dedup, notifications, dashboard) instead of a second system. Trend signals are deterministic and consent-based: manual/imported trend seeds first, then velocity computed over the user's own collected corpus — no social-media scraping without per-source D7 reviews, no trend-API keys.

## Sprint 16 — Content topics model + seed topics
**Goal:** Content opportunities exist as first-class scored items.
- **In:** `Content` category (normalizer + scoring prior 0.6); seed content topics (blog/YouTube/short-form, sample-labeled); dashboard Content Opportunities section (top scored open content items); platform tags preserved through details.
- **Out:** External trend ingestion (Sprint 17); content-specific scoring factors (Sprint 18).
- **Acceptance:** Category/prior/seed/selector tests; live launch seeds new topics idempotently; section renders via CDP.
- **Status:** ✅ Done 2026-12-15 — Content category + 0.6 prior, 4 seed topics, dashboard section. Verified: 144 tests; live launch inserted 4 (total 130), section renders scored topics.

## Sprint 17 — Trend discovery + topic clustering (internal signals)
**Status:** ✅ Done 2026-12-15 — corpus token/tag clusters with 7d velocity, user-confirmed candidates (deduped against existing Content), Emerging Topics panel. Verified: backend+UI tests; live panels render over the 130-item DB.
**Goal:** Emerging topics surface from the user's own corpus, not scraped social feeds.
- **In:** Token/tag clustering over opportunity titles+tags (same-source grouping patterns from Sprint 10); velocity by category/tag (7d vs prior 7d, reusing Sprint 14 trends); generated content-topic candidates with provenance reasons ("12 opportunities mention ‘rebate’ this week"); optional manual trend-seed import (existing JSON import, Content category).
- **Out:** YouTube/TikTok/Reddit scraping (each needs its own D7 review + official RSS/API where available); external trend APIs requiring keys.
- **Acceptance:** Clustering/velocity unit tests incl. false-positive guards (generic tokens); generated candidates dedupe against existing content by URL/title; CDP renders clustered trends.

## Sprint 18 — Content scoring + recommendations integration
**Status:** ✅ Done 2026-12-15 — content demand/competition adjustment inside recommendations with explicit reason strings; feed scores remain pure v2.
**Goal:** Content topics rank by demand, competition, monetization, and personal fit — with reasons.
- **In:** Content-aware factors layered on v2 (demand velocity, competition = similar existing titles inversely, affinity from completed categories/preferred country); recommendations gain `content` kind with explanation strings; details show platform/effort fields already present.
- **Out:** Auto-publishing or scheduling posts (participation is always the user, D7); analytics dashboards for external channels.
- **Acceptance:** Scoring/recommendation tests incl. competition-inverse fixtures; comparison table in worklog; CDP content section shows reasons.

## Sprint 19 — Phase 4 release (v0.4.0)
**Goal:** Content Engine usable daily and tagged.
- **In:** Icon + code-signing decision (from Sprint 15 debt); possible-duplicate merge review if Sprint 17 data warrants; full regression + CDP matrix; README Phase 4 docs; retrospective; tag `v0.4.0`.
- **Out:** Marketplace/Investment phases.
- **Acceptance:** All prior criteria pass; audit state documented; tag pushed.
- **Status:** ✅ Done 2026-12-15 — app icon shipped in Windows config; duplicate merge reviewed and deferred (dismiss-only remains safest); NSIS installer rebuilt at 0.4.0 (unsigned, signing deferred — no certificate); final CDP matrix green (all panels, 10/10 sources idempotent, silent notifications). **Phase 4 complete — tagged `v0.4.0`.**

---

## Phase 5 — Marketplace Intelligence (planned 2026-12-15, after v0.4.0)

Honest scope answer to "would this check marketplaces for underpriced items?": **not by scraping eBay/Facebook/OfferUp** — those surfaces need login or prohibit automated collection (D7 red), and their pages 403/bot-block polite clients. Phase 5 instead: (1) user-curated watchlist with a real profit calculator (official fee schedules), (2) market estimates from *user-exported* sold-comp data + manual price updates with local expiry alerts, (3) an optional official-API path (eBay Browse API) only behind an explicit user credentials decision.

## Sprint 20 — Watchlist + profit calculator
**Goal:** Track candidate flips with honest net-profit math before any automation.
- **In:** `marketplace_items` (migration v8); platforms ebay/facebook-local/facebook-shipped/offerup/mercari/other with researched default fees (eBay 13.6% + $0.40 most categories; FB shipped 10% min $0.80, local $0; OfferUp local $0; Mercari 10% — all verified against official pages 2026-12-15, editable per item); shared calculator (platform fee, net profit, margin on cost, breakeven market price); CRUD IPC (validated); dashboard Marketplace panel (add watch, profit display, price edits, status, delete, link-out).
- **Out:** Any marketplace fetching/scraping; CSV comps (Sprint 21); official APIs (Sprint 22 gate).
- **Acceptance:** Calculator/service tests (fee tiers, breakeven, min-fee); UI test add→profit renders; CDP live add-watch spot-check.
- **Status:** ✅ Done 2026-12-15 — watchlist (v8) + researched fee defaults + calculator + validated IPC + panel shipped. Verified: 160 tests; CDP live add-watch showed Net $62.40 / breakeven $127.78 (eBay math), then test item deleted. No marketplace fetching anywhere.

## Sprint 21 — Sold-comp imports + watch alerts
**Status:** ✅ Done 2026-12-15 — CSV sold-comp imports (quoted-field parser, header aliases) set median estimates on ≥2 similar comps (watching only); expiry ≤7d + stale ≥14d marketplace alerts deduped through the notification path after refresh/import. Verified: 167 tests; CDP panel/add/delete live (native file dialog exercised by tests at service layer, not automated).
**Goal:** Market estimates from data the user legitimately holds; timely nudges.
- **In:** Generic CSV parser (quoted fields) for user-exported sold listings; median comp price matched to watches by token/title similarity sets `market_price`; watch-expiry alerts (>7d existing rules extended to marketplace expiries) after refresh runs; stale-watch reminders (no price update in 14d).
- **Out:** Fetching sold data automatically.
- **Acceptance:** CSV/median/matching tests incl. malformed files; alert dedupe tests; CDP import spot-check with a fixture file via backend test only (no dialog automation).

## Sprint 22 — Official API gate + Phase 5 release (v0.5.0)
**Goal:** Decide and, only if approved, build the eBay Browse API path; release Phase 5.
- **In:** Credentials decision point (user-owned eBay developer app, local env/config gitignored, token never committed — agents.md stop-and-ask); if approved: server-side (main-process) Browse API search for watch keywords with robots/ToS-equivalent API terms recorded, rate limits, fixtures; if not approved: documented deferral. Installer rebuild, full regression + CDP, retrospective, tag `v0.5.0`.
- **Out:** Facebook/OfferUp scraping in all cases (login-walled); auto-buying/messages (participation is always the user).
- **Acceptance:** Decision recorded either way; no credentials in repo; tag pushed.
- **Status:** ✅ Done 2026-12-15 — **decision: DEFER eBay Browse API** (user choice at the gate). No credential handling ships; documented future path: user-owned eBay developer app → Client ID/Secret in gitignored local `.env` → main-process OAuth client-credentials token → Browse API search behind D7-style rate limits, fixtures first. Phase 5 core (watchlist/profit/comps/alerts) releases as `v0.5.0`.

---

## Phase 6 — Investment Research (planned 2026-12-15, after v0.5.0)

Research only — never trading, never order execution. Data from official no-key APIs/RSS (Treasury, FRED, Coinbase, SEC, Federal Reserve/BLS) with per-source reviews; stock *quotes* have no no-key official source, so Sprint 23 covers series/crypto and user-entered stock prices feed simulations later.

## Sprint 23 — Market data foundation (watchlists + snapshots)
**Status:** ✅ Done 2026-12-15 — watchlists/snapshots (v9), Treasury/Coinbase/FRED parsers, seeded UST10Y+BTC, market refresh rides scheduled+manual runs. Verified: 174 tests; CDP live refresh recorded 2 snapshots.
**Goal:** Auto-updating watchlist values from official no-key endpoints.
- **In:** `market_watches` + `market_snapshots` (migration v9); parsers (Treasury CSV, Coinbase inverted rates, FRED CSV); polite client refresh (manual button + after scheduled refreshes when watches exist); latest-value UI panel; add/remove watches.
- **Out:** Stock quotes (no official no-key source); news (Sprint 24); portfolio simulation (Sprint 25).
- **Acceptance:** Parser/service tests on fixtures; live CDP refresh stores snapshots for seeded defaults; failures per-source surfaced, never fatal.

## Sprint 24 — News aggregation (official RSS, watchlist-filtered)
**Status:** ✅ Done 2026-12-15 — filtered Fed/BLS/CoinDesk news live: first all-source refresh inserted Fed 14 + CoinDesk 10 watchlist-matched items (BLS matched 0 that run — filter working, not a fetch failure).
**Goal:** Research headlines that match your watches, from official feeds.
- **In:** RSS sources after per-feed verification (Federal Reserve, BLS, Treasury, CFPB already live, CoinDesk if feed/robots check passes); reuse RSS scraper with watchlist-symbol filtering into Investment opportunities; relevance tags.
- **Out:** Scraped news sites/paywalls; sentiment scores without provenance.
- **Acceptance:** Feed fixtures + filter tests; live run idempotent; non-matching headlines excluded.

## Sprint 25 — Simulation tools + dividend tracking
**Status:** ✅ Done 2026-12-15 — paper positions (weighted-avg cost, snapshot-valued, allocation), user-entered dividend schedules with deduped ≤7d pre-ex alerts (payout estimated from paper quantity). No broker connections, no advice.
**Goal:** Paper-portfolio what-if math and dividend-date awareness from user-entered schedules.
- **In:** Simulated holdings (symbol/qty/avg cost, manual prices or latest snapshots); portfolio value/gain/allocation from snapshots; what-if calculator (shares × price scenarios); dividend schedule entries (ex-date/pay-date/amount) with pre-ex-date alerts via notification dedupe.
- **Out:** Broker connections, order execution, tax advice.
- **Acceptance:** Simulation/dividend unit tests; UI renders portfolio vs snapshots; alerts deduped.

## Sprint 26 — Phase 6 release (v0.6.0)
**Goal:** Investment research usable daily and tagged.
- **In:** Full regression + CDP live-data matrix; audit revisit; README Phase 6 docs; retrospective; installer rebuild; tag `v0.6.0`.
- **Out:** Automated trading (never); personalized financial advice.
- **Acceptance:** All prior criteria pass; no credentials in repo; tag pushed.

---

## Phase 7 — Money OS (planned 2026-12-15, after v0.6.0)

Unification phase: the dashboard, analytics, recommendations, watchlists, and portfolio become one operating picture — plus the two genuinely new systems (income ledger, knowledge graph/learning) and a local assistant. "AI" here means deterministic, explainable local rules over the user's own data — no cloud model, no keys, no telemetry (local-first constraint unchanged).

## Sprint 27 — Income tracking
**Goal:** Record money actually earned and see it monthly/by category.
- **In:** `income_entries` (migration v11); service (add/list/delete, summary: all-time + this-month + by-category + last-6-months buckets); record-from-completed-opportunity (reward as amount, linked); IPC (validated); Income panel (add form, totals, recent entries) + DetailsPanel "Record income" for completed items.
- **Out:** Bank sync/plaid (credentials + cloud — out); tax reporting.
- **Acceptance:** Service tests (validation, month buckets, record-from-opp incl. zero-reward rejection); UI test add/record flows; CDP live add + record-from-completed round-trip.
- **Status:** ✅ Done 2026-12-15 — ledger (v11) + summary + record-from-completed shipped. Verified: 186 tests; CDP live add→render→delete round-trip on the real DB.

## Sprint 28 — Knowledge graph + learning center
**Status:** ✅ Done 2026-12-15 — graph service (per-kind node budgets so symbols aren't crowded out — live-found fix), explorer + lessons shipped. Verified: 191 tests; CDP BTC node click → detail items render.
**Goal:** See how your corpus connects, and learn the domain concepts behind your opportunities.
- **In:** Graph service over local entities (categories, sources, tags, watch symbols, frequent title tokens) with co-occurrence edges; entity explorer UI (select entity → related entities + opportunities); static local lessons (scoring, settlements safety, rebates, automation ethics/D7, dividends basics) as expandable cards.
- **Out:** External knowledge bases; ML embeddings.
- **Acceptance:** Graph builder tests (counts, thresholds, empty DB); lessons render; CDP explorer spot-check.

## Sprint 29 — Local assistant + unified today briefing
**Status:** ✅ Done 2026-12-15 — deterministic intents (expiring/best/income/dividends/completed/watch/help/search) + today briefing shipped; CDP ask round-trip verified live.
**Goal:** Ask Money OS questions in plain words and get grounded answers with links to your data.
- **In:** Deterministic assistant intents (expiring, best-in-category, completed/income totals, upcoming dividends, help) returning answer + opportunity ids; assistant panel (input, answer, clickable results); today briefing line (new this week, expiring ≤7d, top recommendation); command list in help.
- **Out:** LLM/cloud AI (credentials + privacy gate; revisit only by explicit decision).
- **Acceptance:** Intent unit tests incl. unknown queries; UI ask→answer→open-details flow; CDP spot-check.

## Sprint 30 — Phase 7 release (v0.7.0)
**Goal:** Unified Money OS tagged.
- **In:** Full regression + CDP matrix (income, graph, lessons, assistant, refresh, notifications); audit revisit; installer rebuild; README Phase 7 docs; retrospective; tag `v0.7.0`.
- **Out:** New external integrations.
- **Acceptance:** All prior criteria pass; tag pushed.

---

## Sprint 31 — Optional local LLM assistant (Ollama)
**Status:** Active (2026-12-15) — off by default; sends only a compact summary of the user's local opportunities to their own Ollama process (127.0.0.1:11434) when explicitly enabled and asked. Any Ollama/model/network failure falls back to the Sprint 29 deterministic assistant with a visible warning. Default model `llama3.1:8b` (verified present on the dev machine 2026-12-15; settings-editable, never downloaded automatically).
- **In:** Ollama client (chat + tags, timeouts, typed errors); settings `llmEnabled`/`llmModel`; `askAssistantWithLlm` (context = top scored + expiring + watches + income; deterministic refs); IPC ask-llm/status (validated); Assistant panel toggle + model/status display + mode badge; fixture tests with fake fetch.
- **Out:** Auto-downloading models; cloud LLMs; sending data anywhere but localhost; background LLM runs (only on explicit Ask).
- **Acceptance:** Disabled ⇒ zero LLM calls (test); fake-Ollama success ⇒ mode=llm with ranked refs; failure ⇒ deterministic fallback + warning; CDP live: toggle on, ask "best offers", real llama3.1:8b answer or graceful fallback shown.

---

## Parking lot (do not scope until Phase 1 ships)

| Phase (architecture.md) | Contents | Trigger to plan |
|---|---|---|
| Phase 2 — Additional sources | **Planned as Sprints 6–11 above** (upgrades+scheduler, notifications, 2 source waves to ≥10, scoring/dedup v2, v0.2.0) | After v0.1.0 ✅ |
| Phase 3 — Intelligence | **Done as Sprints 12–15 above** (personalized scoring/hourly, analytics, recommendations/trends, v0.3.0) | After Phase 2 stable ✅ |
| Phase 4 — Content Engine | **Done as Sprints 16–19 above** (content model, internal trend clustering, content scoring, v0.4.0) | Explicit go-ahead ✅ |
| Phase 5 — Marketplace Intelligence | **Done as Sprints 20–22 above** (watchlist+profit calculator, user-exported comps/alerts, API gate deferred + v0.5.0). No marketplace scraping: eBay/FB/OfferUp are login/anti-automation surfaces. | Explicit go-ahead ✅ |
| Phase 6 — Investment Research | **Planned as Sprints 23–26 above** (official-API watchlists/snapshots, filtered RSS news, paper simulation/dividends, v0.6.0; not trading) | Explicit go-ahead ✅ |
| Phase 7 — Money OS | **Planned as Sprints 27–30 above** (income ledger, knowledge graph + lessons, local assistant + briefing, v0.7.0). Dashboard/analytics/recommendations already exist from earlier phases — this phase unifies and fills the gaps. | Explicit go-ahead ✅ |

Rule: a parking-lot item becomes a sprint only by amending this file + a `worklog.md` *why* entry first.
