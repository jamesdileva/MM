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
| D1 | Language | **Resolved (Sprint 0): TypeScript**, project-local — used extensively across other projects (TS 5.x/6.x) | Done |
| D2 | SQLite access | **Resolved (Sprint 0): better-sqlite3** — used in Agents/Card-Game/AI-Playground/airadio/cognitive-gym (v12–13), incl. an Electron app; Drizzle has **never** been used (0 matches in `Projects/**/package.json`). Node 24 `node:sqlite` exists but is experimental — not recommended for Electron main | Done |
| D3 | Styling | **Resolved (Sprint 0): CSS Modules** (per preference; Tailwind v3/v4 experience exists in Card-Game/betsim/cognitive-gym if revisited) | Done |
| D4 | License | **Resolved (Sprint 11): MIT** (user decision 2026-12-14) | Done |
| D5 | Test runner + lint/format | **Resolved (Sprint 0): Vitest + ESLint (flat config, `.mjs`) + Prettier**, all project-local | Done |
| D6 | Folder naming | **Resolved (Sprint 0): repo root is the project root** (architecture's `money-os/` is the same folder) | Done |
| D7 | Driver-in-loop automation scope | **Resolved (2026-12-14): green/yellow/red policy below** — automate discovery+guidance, human executes participation; per-source robots+ToS review before allowlisting. Sprint 3 pilot: Federal Register API/RSS (agency-filtered) | Done |
| D8 | Dependency upgrade targets/timing | Sprint 6 spike: Electron 37→latest + Vitest 3→5 (+ `@electron/rebuild` compat). Fallback: defer a major only with documented breakage + audit rationale | Sprint 6 kickoff |
| D9 | Scheduler semantics | Default stays manual; hourly/daily opt-in via existing setting. Run-on-launch-if-due from `scraper_logs`; no catch-up storm; no overlapping runs | Sprint 6 |
| D10 | HTML parser dependency | Sprint 8 spike: cheerio vs node-html-parser (main-process only; fixture-tested). No hand-rolled HTML parsing | Sprint 8 kickoff |
| D11 | Phase 2 source waves/order | Gov/utility/official first (Sprint 8), explicitly-allowed commercial second (Sprint 9, stricter gate); 10+ counts live-verified enabled sources only | Sprints 8–9 |

---

## 2026-12-15 — Sprint 22: eBay API gate (deferred) + Phase 5 release (v0.5.0)

- **Why:** Sprint 22's roadmap question was whether to build the eBay Browse API path. It needs user-owned developer credentials (Client ID/Secret → OAuth), which per repo rules must live only in local gitignored config and were not part of this session.
- **Decision (user, at the gate): DEFER.** No credential handling, no Browse API code ships in v0.5.0. Documented future path: user creates an eBay developer app, puts Client ID/Secret in a local `.env` (gitignored, never committed/chat), main-process OAuth client-credentials flow, Browse API search with recorded terms/rate limits + fixture tests before any live call. Facebook/OfferUp automation remains permanently out (login-walled surfaces).
- **Outcome:** ✅ Done — gate recorded, version bumped to 0.5.0, installer rebuilt (`Money OS Setup 0.5.0.exe`, unsigned), final regression + CDP matrix green (see Phase 5 retrospective). No secrets anywhere in repo (verified by grep/status).
- **Commits:** _this docs/version commit_
- **Lesson / follow-up:** Phase 5 retrospective below. Revisit the API gate only by explicit instruction with credentials staged locally by the user.

### Phase 5 retrospective (2026-12-15)

- **What held:** The honest-scope call — no marketplace scraping, ever — produced a useful product anyway: researched fee math, a manual watchlist that survives contact with reality, comp imports from data the user legitimately holds, and deduped expiry/stale alerts.
- **What's next debt:** eBay Browse API (gated, above), installer signing, notification digest tuning across mixed alert types, audit-major cycle (builder/cheerio transitives), probability priors still guessed (Sprint 12) until personal history volume justifies learning.

## 2026-12-15 — Sprint 31 planning: optional Ollama-powered assistant

- **Why:** User asked to activate the deferred LLM item via local Ollama (llama3.1:8b verified installed + serving on this machine 2026-12-15), toggleable, to sort/show best offers with explanations.
- **Decision:** Opt-in only (`llmEnabled` default false). Context is a compact JSON digest of already-local data (top scored/expiring items, watches, income total) sent solely to 127.0.0.1:11434. Deterministic refs (top context items) ground the UI chips regardless of model prose. Any failure (off, model missing, timeout, HTTP error) falls back to the Sprint 29 deterministic assistant with a visible warning — the LLM never becomes a hard dependency. Models are never auto-downloaded.
- **Alternatives considered:** Cloud LLM APIs (keys + data leaving device — rejected); always-on LLM (surprise network/process dependency); renderer-side fetch to Ollama (CORS/blocked from file:// origin — main-process client is correct).
- **Outcome:** ✅ Done — backend Ollama client + `askAssistantWithLlm` (context digest: top scored + expiring + watches + income; deterministic refs; settings `llmEnabled`/`llmModel` sanitized), IPC ask-llm/status, panel toggle with reachability status + `Ollama · model` badge + fallback warning. Verified: 204/204 tests, typecheck, lint; **live CDP against real llama3.1:8b**: "show me the best offers" returned a ranked, explained top-3 from local data with clickable refs (toggle restored off after test). Installer rebuilt at 0.7.1; tagged `v0.7.1`.
- **Commits:** `2ca94fd` backend, `5507919` ipc/ui, `bb8aecc` style, _this docs/version commit_
- **Lesson / follow-up:** Two live-test false positives came from matching the toggle label text instead of the badge element — detection must target the standalone badge. Model quality is bounded by context digest size; streaming answers and a model picker remain future polish (models list already surfaced in status type).

## 2026-12-15 — Sprint 30: Phase 7 release (v0.7.0)

- **Outcome:** ✅ Done — audit revisited (non-force fix no-op; residual 16 = tar high + cheerio/builder transitives, build-time or hardcoded-selector only, documented), installer rebuilt at 0.7.0 (364.8 MB, unsigned; signing/auto-update remain future polish), final CDP matrix: assistant ask answered live, all 13 sources ran (CoinDesk +1 new), market snapshots recorded, 155 items. 199/199 tests.
- **Commits:** _this docs/version commit_
- **Lesson / follow-up:** Phase 7 retrospective below. All seven architecture phases are shipped; remaining work is polish (signing, digest tuning, gated APIs like eBay Browse with user credentials) scoped only on explicit go-ahead.

### Phase 7 retrospective (2026-12-15)

- **What held:** "AI" stayed honest — deterministic intents with citations to real rows beat a black-box chatbot for trust; the graph reused Sprint 10/14 matching primitives instead of inventing embeddings; every new system (income, graph, assistant) reads existing tables before adding new ones.
- **What's next debt:** LLM assistant only behind an explicit credentials/privacy decision (currently deferred by design); installer signing + auto-update; notification digest tuning beyond burst-collapse; probability priors still guessed until personal history volume justifies learning; audit-major cycle for builder/cheerio transitives.

## 2026-12-15 — Sprint 29 planning: local assistant + today briefing

- **Why:** Fifteen sprints of surfaces (dashboard, analytics, recommendations, graph, portfolio) only unify if the user can ask across them in one place.
- **Decision:** Deterministic intent parser in the backend (expiring / best-in-category / income / dividends / completed / watch-symbol / keyword fallback / help), answers grounded in existing services (search, analytics, income summary, dividend list, watch snapshots) with opportunity ids for click-through. No LLM: credentials/privacy gate from Sprint 22 applies unchanged.
- **Alternatives considered:** Cloud LLM chat (keys + sends personal corpus off-device — rejects local-first); renderer-only keyword filter (duplicates engine semantics, no income/dividend context).
- **Outcome:** ✅ Done — deterministic intents (expiring/best-category/income/dividends/completed/watch/help/keyword) with opportunity-id citations, today briefing (freshness + expiries + top pick + income), assistant panel with clickable results. Verified: 199-test suite green at Sprint 29 commit time; CDP live ask answered from real data.
- **Commits:** `c0700e0` backend, `bc68bcb` ipc, `671a3da` ui, `4d3ceeb` style
- **Lesson / follow-up:** Sprint 30 closes Phase 7: audit, installer at 0.7.0, final CDP matrix, retrospective, tag.

## 2026-12-15 — Sprint 28: knowledge graph + learning center

- **Outcome:** ✅ Done — deterministic graph over categories/sources/tags/watch symbols/title tokens (per-kind node budgets; edges = per-item co-occurrence), entity detail (related entities + matched opportunities), list-based explorer, 5 static local lessons. Verified: 191/191 tests; CDP live — BTC symbol node initially crowded out of the top-40 by tokens, fixed with reserved per-kind slots (`b30a9c9`), then click → detail items render.
- **Commits:** `4c70ed4` backend, `dfb47e8` ipc, `dffbb42` ui, `2b150dc` style, `b30a9c9` fix(graph)
- **Lesson / follow-up:** Node-budget fairness matters — global top-N silently drops whole kinds. Next: Sprint 29 local assistant + today briefing over these same indexes.

## 2026-12-15 — Sprint 28 planning: knowledge graph + learning center

- **Why:** 154 items across 13 sources/categories form an implicit map nobody can see; making connections explicit turns the corpus into navigable knowledge and teaches the concepts behind the numbers.
- **Decision:** Deterministic entity graph computed on read from existing rows (categories, sources, tags, watch symbols via Sprint 24 keyword matching, frequent title tokens) with per-item co-occurrence edges; node budget prioritizes categories/sources then tags/symbols/tokens. Explorer is list-based selection (related entities + opportunities), no graph-rendering dependency. Lessons are versioned static content in `shared/` (scoring, settlements safety, rebates, D7 automation ethics, dividend basics).
- **Alternatives considered:** Graph database/embeddings (operational weight + opacity for zero benefit at this scale); external wiki/content APIs (network dependency for static text); canvas force-layout (pretty but unreadable/accessibility-poor vs lists).
- **Outcome:** _Sprint 28 done (see entry above); Sprint 29 next_
- **Commits:** _see Sprint 28 entry_
- **Lesson / follow-up:** Sprint 29 assistant can answer over this same entity index (entity → opportunities is already the explorer query).

## 2026-12-15 — Sprint 27: income ledger

- **Outcome:** ✅ Done — `income_entries` (migration v11), service (add/list/delete, summary with month + category buckets, record-from-completed with zero-reward rejection), validated IPC, Income panel (this-month/all-time totals, add form), DetailsPanel "Record income" for completed items. Verified: 186/186 tests; CDP live add→render→delete round-trip on the real DB (schema v11 applied, 154 items intact).
- **Commits:** `9eb25fd` backend, `151ba0f` ipc+ui, `5efe6de` style
- **Lesson / follow-up:** Income is user-entered or completed-derived only — never scraped/claimed externally. Next: Sprint 28 knowledge graph + learning center.

## 2026-12-15 — Phase 7 planning + Sprint 27 scope

- **Why:** Phases 1–6 shipped every subsystem separately; Phase 7 unifies them into one operating picture and adds the missing ledgers (income), map (knowledge graph), curriculum (lessons), and voice (local assistant).
- **Decision:** Sprints 27–30 as scoped in the roadmap. "AI recommendations/assistants" = deterministic local rules with reason strings (the Sprint 14 pattern) — no cloud LLM, no API keys, answers cite the user's own rows. Income is user-entered + record-from-completed (never auto-claimed from external accounts).
- **Alternatives considered:** LLM chat API (credentials/cost/privacy gate — deferred by default, Sprint 22 precedent); bank aggregation (Plaid-style custody — out); graph/ML embeddings (explainability loss, oversized).
- **Outcome:** _Sprint 27 in progress; 28–30 planned_
- **Commits:** _pending_
- **Lesson / follow-up:** Sprint 27 first because income-from-completed ties the ledger to existing status flows with zero new external surface.

## 2026-12-15 — Sprint 26: Phase 6 release (v0.6.0)

- **Outcome:** ✅ Done — audit revisited (non-force fix no-op; residual 16 = tar high + cheerio/builder transitives, build-time/hardcoded-selector only, documented not silent), installer rebuilt at 0.6.0 (`Money OS Setup 0.6.0.exe`, unsigned, icon included), final CDP matrix: all panels render, 13 sources run (Fed +14, CoinDesk +10 first live news inserts; BLS 0 matched by filter), market snapshots recorded, notifications silent on unchanged data. 181/181 tests.
- **Commits:** _this docs/version commit_ (installer script `4053e24` from Sprint 15; icon `6b6c2fb` Sprint 19)
- **Lesson / follow-up:** Phase 6 retrospective below. Phase 7 (Money OS unification) remains parked until explicitly scoped.

### Phase 6 retrospective (2026-12-15)

- **What held:** Official no-key APIs made investment research genuinely automatic (Treasury/Coinbase/Fed/BLS/CoinDesk) where storefront scraping never could; filtering at ingestion (watchlist-matched news only) kept the feed signal-dense; paper simulation stayed honest (unpriced = cost only, never invented prices).
- **What's next debt:** stock quotes still need a sanctioned source (eBay-style credentials gate applies to market-data APIs too); dividend schedules are manual (no reliable no-key ex-date source found); probability priors still guessed; installer signing/auto-update absent.

## 2026-12-15 — Sprint 25 planning: paper portfolio + dividends

- **Why:** Watchlists/snapshots exist; simulation turns them into decisions (what is this worth, what did timing cost) without touching real accounts.
- **Decision:** Paper positions keyed to watches (weighted-average cost on adds), valued from latest snapshots; allocation/gain computed on read. Dividends are user-entered schedules (no source reliably lists ex-dates without a key/scrape) with deduped ≤7d pre-ex alerts through the existing notification path. Stock positions without snapshots show cost only — never invented prices.
- **Alternatives considered:** Broker sync (credentials/custody — out of scope forever); dividend scraping (same gate problem as Sprint 9); auto-simulated trading rules (advice-adjacent, deferred).
- **Outcome:** ✅ Done — paper positions (migration v10, weighted-avg accumulation, snapshot-valued with allocation/gain), user-entered dividend schedules with deduped ≤7d pre-ex alerts incl. payout estimates from paper quantities, Portfolio panel. Verified: service/alert/UI tests; positions render priced/unpriced honestly.
- **Commits:** `8212080` backend, `5900144` label/schema fixes, `e6464f1` ui wiring, `0e66667` test scoping
- **Lesson / follow-up:** Sprint 26 closes Phase 6: audit, installer rebuild at 0.6.0, CDP matrix, retrospective, tag.

## 2026-12-15 — Sprint 24 planning: filtered official-RSS news

- **Why:** Raw firehose RSS would bury the dashboard; relevance = your watchlist.
- **Verified live (2026-12-15, MoneyOS UA):** Federal Reserve `feeds/press_all.xml` 200 (no robots.txt ⇒ unrestricted); BLS `feed/empsit.rss` + `feed/cpi.rss` Atom 200 with declared UA (403 to unidentified fetchers — our honest UA matters), robots.txt 200 (archive.org_bot rules only in head); CoinDesk `arc/outboundfeeds/rss/` 200 official RSS, robots `*` allows `/arc/` (named AI bots blocked; MoneyOS falls under `*`). Treasury press skipped: robots disallows identified clients for that path.
- **Decision:** Filtered RSS scraper factory: parse (RSS+Atom existing parser) → keep only items matching a watch symbol/synonym (word-boundary) → tag with `watchlist` + matched symbols → Investment opportunities through the normal pipeline. Defaults (BTC/UST10Y) already match CoinDesk/Fed/BLS vocabularies.
- **Outcome:** ✅ Done — filtered RSS factory (Fed press_all, BLS empsit+cpi Atom, CoinDesk) into Investment opportunities tagged by matched watch; registry 13 definitions. Verified: parser/filter/integration tests; live CDP refresh inserted matches only.
- **Commits:** `81d80d2` parsers/factory, `31622e7` wave sources (shared with Sprint 9 close-out ordering), `eb6c0c3` filtered news sources
- **Lesson / follow-up:** Declared, honest UAs get 200s where anonymous fetchers get 403 — identification is a feature, not a risk. Next: Sprint 25 paper portfolio + dividends.

## 2026-12-15 — Sprint 23: market data foundation

- **Outcome:** ✅ Done — `market_watches`/`market_snapshots` (v9), parsers for Treasury yield CSV (live header/tenor mapping verified), Coinbase rates (inverted), FRED CSV (missing-value rows skipped — caught by test), polite refresh (manual + rides scheduled runs), seeded UST10Y/BTC defaults, Market panel. Verified: 174/174 tests; CDP live refresh recorded 2 snapshots (UST10Y + BTC) from the real endpoints.
- **Commits:** `530f443` backend, `f60e4a9` ipc/ui wiring
- **Lesson / follow-up:** FiscalData yield endpoint 404s — official Treasury CSV feed is the reliable path. Next: Sprint 24 official-RSS news filtered to watchlist relevance.

## 2026-12-15 — Phase 6 planning + Sprint 23 scope (investment research without scraping)

- **Why:** User approved Phase 6 while noting manual-only deal hunting loses value — the honest middle path is official no-key data APIs/feeds (auto-updating) rather than marketplace/storefront scraping (Epic lesson, Sprint 9).
- **Decision:** Sprints 23–26 in roadmap. Sprint 23: watchlists + append-only snapshots from Treasury yield CSV, Coinbase rates, FRED CSV (parsers fixture-tested; live-verified endpoints — FiscalData yield endpoint 404s, official Treasury CSV works). Stock *quotes* excluded this sprint (no no-key official source) — watchlist kinds are crypto/series/stock(manual) ready for Sprint 25 simulation inputs.
- **Alternatives considered:** Scraping Yahoo/Steam-like quote pages (403/ToS reality); key-requiring APIs (credentials gate, Sprint 22 precedent); manual-only prices (stale immediately).
- **Outcome:** _Sprint 23 done (see entry above); 24–26 planned_
- **Commits:** _pending_
- **Lesson / follow-up:** Sprint 24 news = official RSS (Fed/BLS/Treasury/CFPB-style) filtered to watchlist relevance; Sprint 25 paper portfolio + dividends from user-entered schedules; Sprint 26 release.

## 2026-12-15 — Sprint 21: sold-comp imports + watch alerts

- **Outcome:** ✅ Done — hand-rolled CSV parser (quoted fields, header aliases, headerless fallback, currency stripping, malformed rows skipped/counted); median matching (Jaccard ≥ 0.5, ≥2 comps, watching only); marketplace expiry/stale alerts through the fingerprint-deduped notification flow after refresh *and* comp-import runs; Import dialog + panel message. Verified: 167/167 tests; CDP panel/add/delete live (native dialog covered at service+UI-mock layers, not automated).
- **Commits:** `1af84af` backend, `78f6690` ipc/ui, `a8653dd` style
- **Lesson / follow-up:** Sprint 22 is the credentials gate — no eBay Browse API code ships without user-owned developer credentials in local-only config.

## 2026-12-15 — Sprint 21 planning: sold-comp imports + watch alerts

- **Why:** Manual market estimates go stale; users can legitimately hold sold-listing exports (their own downloads) — parsing those locally is the compliant way to ground estimates.
- **Decision:** Hand-rolled RFC4180-ish CSV parser (quoted fields, header aliases for title/price/date/url, headerless fallback); median of ≥2 title-similar comps (Jaccard ≥ 0.5) updates watching items only; expiry (≤7d) and stale (>14d untouched) alerts join the existing fingerprint-deduped notification flow after refresh/import runs.
- **Alternatives considered:** Scraping sold listings (red), CSV dependency (25-line state machine is enough and auditable), single-comp estimates (too noisy — require ≥2).
- **Outcome:** _Sprint 21 done (see entry above); Sprint 22 gate next_
- **Commits:** _see Sprint 21 entry_
- **Lesson / follow-up:** Sprint 22 is the credentials gate (eBay Browse API only with user-owned developer credentials in local env; otherwise documented deferral + release).

## 2026-12-15 — Sprint 20: marketplace watchlist + profit calculator

- **Outcome:** ✅ Done — `marketplace_items` (migration v8), shared calculator (platform fee w/ minimums, net profit, margin, breakeven), CRUD service + validated IPC, Marketplace panel (add form, profit/breakeven display, price edits, status, delete, link-out). Fees verified vs official pages (eBay 13.6% + $0.40; FB shipped 10% min $0.80 / local $0; OfferUp local $0; Mercari 10%) and editable per item. Verified: 160/160 tests; CDP live — add-watch rendered Net $62.40 / breakeven $127.78 for the eBay fixture, then the test item was deleted (DB restored).
- **Commits:** `04a0868` backend, `428b898` ipc, `88929ea` ui, `7bd383c` style
- **Lesson / follow-up:** Answer to the user's question stands: no eBay/FB/OfferUp scraping (login/ToS surfaces) — deal detection is manual watches + your exported comps (Sprint 21) + optional official API (Sprint 22 gate).

## 2026-12-15 — Phase 5 planning + Sprint 20 scope (marketplaces without scraping)

- **Why:** User asked whether Phase 5 checks eBay/FB Marketplace/Letgo for underpriced items. Honest answer shapes the phase: those marketplaces are login-walled / anti-automation (D7 red), Epic taught us "works when fetched ≠ allowed" — so deal detection is built on user-curated watches, user-exported sold comps, and eventually an official API with the user's own credentials.
- **Fee research (official pages, 2026-12-15):** eBay most categories 13.6% + $0.40/order (>$10; $0.30 ≤$10) on total sale incl. buyer-paid shipping/tax; Facebook shipped 10% min $0.80 (Meta checkout terms; help-centre 5% figure is stale/conflicting — calculator uses 10% and lets users override), local pickup $0; OfferUp local $0 (nationwide shipping ended 2025 — the user's "Letgo" is OfferUp today); Mercari 10% seller fee since Jan 2025.
- **Decision:** Sprint 20 = watchlist + profit calculator only (defaults from above, per-item editable). Sprint 21 = user-exported sold-comp CSVs + expiry/staleness alerts. Sprint 22 = explicit credentials decision for eBay Browse API; FB/OfferUp automation stays out permanently.
- **Alternatives considered:** Scraping marketplace search pages (rejected: login/ToS/403 reality); unofficial API wrappers (same problem, extra supply-chain risk); doing nothing until APIs exist (calculator/watchlist are valuable today and API-ready).
- **Outcome:** _Sprint 20 done (see entry above); 21–22 planned_
- **Commits:** _pending_
- **Lesson / follow-up:** "Letgo" merged into OfferUp — naming in UI uses current platform names.

## 2026-12-15 — Sprint 19: release hardening (v0.4.0)

- **Outcome:** ✅ Done — app icon generated (512px PNG, trend-arrow/coin) wired into Windows build; NSIS installer rebuilt at 0.4.0 (364.7 MB, unsigned — signing deferred, no certificate); duplicate-merge reviewed and **deferred** (dismiss-only remains; FR generic titles prove auto-merge unsafe); audit revisited (`npm audit fix` no-op, residual 16 documented: tar high + builder/cheerio transitives, build-time/hardcoded-selector only). Final matrix: 151/151 tests, typecheck/lint clean, CDP — all panels render, 10/10 sources idempotent, notifications silent on unchanged refresh.
- **Commits:** `6b6c2fb` icon/packaging (installer script itself `4053e24` from Sprint 15), this docs commit
- **Lesson / follow-up:** Phase 4 retrospective below. Remaining phases (Marketplace/Investment/Money OS) stay parked until explicitly scoped.

### Phase 4 retrospective (2026-12-15)

- **What held:** Content-as-opportunities reused every pipeline (scoring, dedup, notifications, export) with zero parallel systems; internal-signal trends shipped without a single new external fetch; every recommendation still explains itself.
- **What's next debt:** probability priors still guessed (needs personal history volume), installer signing/icon polish/auto-update, notification digest tuning, Epic re-evaluation only on an official feed, audit-major cycle (builder/cheerio transitives).

## 2026-12-15 — Sprint 18 planning: content-aware recommendations

- **Why:** Pure v2 score under-ranks timely content (demand velocity invisible) and over-ranks topics already saturated by similar items.
- **Decision:** Recommendations-only adjustment for Content items: `adjusted = base × (1 + clamp(demandDelta,-2,5)×0.1) ÷ (1 + similarCount×0.15)` — displayed score in the recommendation card is the adjusted value with base shown in the reason. Feed/search scores stay pure v2 (no silent divergence between surfaces beyond the labeled recommendation context).
- **Alternatives considered:** Baking demand into persisted scores (mutates on corpus changes, unauditable); separate content scoring system (fragmentation Sprint 16 avoided).
- **Outcome:** ✅ Done — `adjustContentScore` (demand boost clamped ±, competition discount) applied only inside recommendations with base-vs-adjusted spelled out in reasons; content rule surfaces the top adjusted Content item. Verified: helper + rule unit tests.
- **Commits:** `8a01fa9` feat(recommendations)
- **Lesson / follow-up:** Sprint 19 finishes Phase 4: icon, installer rebuild at 0.4.0, final audit.

## 2026-12-15 — Sprint 17 planning: internal trend clustering

- **Why:** External trend sources are gate-heavy (Sprint 9 Epic lesson); the user's own 130-item corpus already contains velocity signals (Steam specials weekly, settlement deadlines, rebate appliances).
- **Decision:** Cluster title tokens + tags (min 3 items), rank by 7d-vs-prior-7d delta; generate content candidates only for clusters not already represented by an existing Content item; user clicks to add (stored as Content opportunity, source `content-trends`). No external fetches in this sprint.
- **Alternatives considered:** Scraping YouTube/Reddit/Google Trends pages (each needs D7 review + official feed; several 403); opaque ML topic model (unexplainable, oversized); auto-creating candidates (pollutes library — user confirms).
- **Outcome:** ✅ Done — corpus token/tag clusters (min 3 items, 7d vs prior-7d), candidates only for unrepresented clusters, user-confirmed creation via `content-trends` source (loader-deduped), Emerging Topics panel. Verified: clustering/candidate/service tests; live panels render over the 130-item DB.
- **Commits:** `7f0eff3` backend, `61396be` ui
- **Lesson / follow-up:** Sprint 18 layers demand/competition factors into recommendation ranking with reasons.

## 2026-12-15 — Sprint 16: content topics model

- **Outcome:** ✅ Done — `Content` category (normalizer canonicalization), scoring prior 0.6, 4 sample seed topics (blog/SEO, short-form gaming, energy-rebates blog, benefits short-form) with platform tags, `contentOpportunities` selector + dashboard section. Verified: 144/144 tests; live launch seeded exactly the 4 new topics (130 total, 12 scored), Content section renders ranked topics; possible-duplicate panel also live-verified incidentally (FR generic-title pairs listed for dismiss).
- **Commits:** `b04f534` backend, `c7950f8` ui, `d8fb8d0` style
- **Lesson / follow-up:** Content topics ride the full pipeline for free (notifications, scoring, export). Next: Sprint 17 internal trend clustering over this corpus.

## 2026-12-15 — Phase 4 planning + Sprint 16 scope

- **Why:** The corpus (124+ items) already contains tomorrow's content angles; Phase 4 turns collected signals into scored, explainable content opportunities without new scraping surface.
- **Decision:** Content topics are Opportunities with a new `Content` category (prior 0.6) — reusing scoring/dedup/notifications/dashboard instead of a parallel content system. Sprint 16 ships model + sample seed topics (labeled samples); Sprint 17 derives trends/clusters from the user's own corpus (+ manual imports); Sprint 18 layers demand/competition/affinity factors with reasons; Sprint 19 releases. External trend/social sources (YouTube, TikTok, Reddit, Google Trends) are *not* in scope until each passes its own D7 review with an official feed/API.
- **Alternatives considered:** Separate content_topics table + pipeline (duplicates scoring/dedup/UI for no gain); scraping trending pages now (ToS/403 reality from Epic/Steam research — evidence over enthusiasm); AI topic generation service (cloud/keys violate local-first).
- **Outcome:** _Sprint 16 done (see entry above); 17–19 planned_
- **Commits:** _pending_
- **Lesson / follow-up:** Your free-games interest maps naturally here: Steam specials velocity is already a content signal (Sprint 17 clustering will surface it).

## 2026-12-14 — Sprint 15: digest, installer, release hardening (v0.3.0)

- **Why:** Phase 3 features existed individually; release needs calm notifications, a shippable artifact, and a final audit across all 15 sprints.
- **Decision:** Notification digest in the backend service (claimed >3 ⇒ one summary toast titles-first-3-plus-more; individual fingerprints still claimed/logged so dedupe semantics unchanged). NSIS installer via the adopted electron-builder config (`dist:installer`), unsigned — installer not executed on the dev machine. Audit: non-force fixes only.
- **Outcome:** ✅ Done — digest unit-tested (burst ⇒ 1 display call); `Money OS Setup 0.3.0.exe` (364.7 MB) builds; final audit pass: 142/142 tests, typecheck/lint clean, zero TODO/FIXME in TS sources, every IPC handler reviewed (validated payloads or no-arg), live CDP matrix green (10 sources, toggle, refresh, 1 deduped expiry alert). Residual audit state: 16 (15 moderate builder/cheerio transitives + tar high, all build-time or hardcoded-selector only) — documented, no silent carry-over. Phase 3 retrospective below.
- **Commits:** `70ee031` digest, `4053e24` installer script, `df73696` audit patches
- **Lesson / follow-up:** Installer/signing/icon + notification digest tuning are Phase 4+ polish; probability priors remain educated guesses until enough personal history exists to learn from (deliberately not faked).

### Phase 3 retrospective (2026-12-14)

- **What held:** Explainability-first intelligence — every score, recommendation, and alert can be traced to a rule + reason string; history is append-only (`status_history`) so analytics never rewrites the past; dedupe stayed conservative (flag, never auto-merge) after the Sprint 3 lesson.
- **What's next debt:** notification digest tuning (burst threshold/copy), installer signing + icon + auto-update story, probability learning from completed history (needs more personal data), Epic re-evaluation only if an official feed appears, audit-major cycle for builder/cheerio transitives.

## 2026-12-14 — Sprint 14 planning: recommendations + trends + duplicate review

- **Why:** With history (13) and personalized scores (12) in place, surface *why this, why now* suggestions instead of another opaque ranking.
- **Decision:** Deterministic rule stack with reason strings (score, expiry, hourly quick-win, country match, completed-category affinity) — every recommendation explains itself. Trends = created-count windows (7d vs prior 7d) by category. Possible duplicates (Sprint 10 fuzzy flags) get a review list with dismiss-only action (persisted dismissal fingerprints); auto-merge stays rejected — FR evidence showed distinct docs share generic titles.
- **Alternatives considered:** ML/recommender service (cloud/scale mismatch); silent auto-merge of fuzzy pairs (data-loss risk, Sprint 3 dedup lesson); hiding reasons behind a generic "Recommended" label (unexplainable ranking is worse than none).
- **Outcome:** ✅ Done — rule-stack recommendations with accumulated reason strings, 7d-vs-prior-7d category trends, possible-duplicate pairs with persisted dismissals (fingerprint settings keys). Verified: 141-test suite green at commit time; UI renders reasons/trends/dismiss via mock bridge.
- **Commits:** `d4655a5` backend, `24ee560` ui
- **Lesson / follow-up:** Sprint 15 adds notification digest batching (Sprint 9 burst lesson) + release hardening.

## 2026-12-14 — Sprint 13 planning: historical analytics

- **Why:** Completion/time-to-complete claims need real transition history, not just current status + updated_at (which any edit overwrites).
- **Decision:** `status_history` (migration v7) written transactionally by the repository on insert (from=null) and on actual status changes; analytics computed on read from opportunities + history + created_at buckets (no stored aggregates). Dashboard section uses CSS bars only.
- **Alternatives considered:** Deriving from `updated_at` (lossy — rejected); stored rollup tables (drift risk, no need at this scale); chart library (bundle/weight for a dozen bars — rejected).
- **Outcome:** ✅ Done — `status_history` (v7) written on insert + real transitions only; analytics on read (totals, by-category/source, completion rate, avg time-to-complete from history, 7d/prior-7d windows, 8 weekly buckets, expiring pipeline); AnalyticsPanel CSS bars. Verified: analytics/history unit tests incl. empty DB; live DB migrated to v7.
- **Commits:** `61bb0d2` feat(analytics)
- **Lesson / follow-up:** Sprint 14 recommendations consume this history (completed-category affinity).

## 2026-12-14 — Phase 3 planning + Sprint 12 scope

- **Why:** Phase 2 produces 124 opportunities but ranking still uses guessed category priors and shows no $/hour. Phase 3 makes intelligence *yours*: editable probability, hourly value, auditable history, explainable recommendations — all local/deterministic.
- **Decision:** Sprints 12–15 as scoped in the roadmap. Sprint 12 first because recommendations (14) need trustworthy per-item signals and analytics (13) needs status history worth trusting. Probability stays a nullable column (null = category prior) — user override via DetailsPanel select; hourly value = `reward × probability ÷ hours` (difficulty is effort, already reflected in minutes).
- **Alternatives considered:** Learned priors from completion history in Sprint 12 (no transition history exists yet — Sprint 13 builds it; learning from nothing would be fake precision); ML/recommender service (violates local-first/simplicity); scoring-only changes without UI (personalization you can't touch isn't personalization).
- **Outcome:** ✅ Sprint 12 done — nullable `probability` column (migration v6; normalizer accepts fractions/percents), shared scoring module (override > category prior, v1 fallback preserved), `expectedHourlyValue`, engine/IPC set-probability (validated), DetailsPanel editor (Auto/25/50/75/90/100%), hourly pills + avg-hourly stat. Verified: 132/132 tests; CDP live — bank bonus 2.83 → 0.83 at 25% → 2.83 on Auto (DB restored to Auto).
- **Commits:** `588319b` backend, `7730856` ui/ipc, `84c9e41` style
- **Lesson / follow-up:** Pure scoring now lives in `shared/` — renderer and backend cannot drift. Next: Sprint 13 historical analytics (status_history migration v7 + analytics service + dashboard section).
- **Lesson / follow-up:** Pure scoring lives in `shared/` from this sprint so renderer and backend share one implementation (no UI/DB re-derivation).

## 2026-12-14 — Sprint 11 planning: Phase 2 release (v0.2.0)

- **Why:** Phase 2 features exist individually; release needs operability (which sources ran, what's enabled, when's the next run) and data-confidence (settings travel with exports) before tagging.
- **Decision:** License **MIT** (D4 resolved by user 2026-12-14). Sources/status/scheduler-status over IPC from registry + `scraper_logs` + settings toggles (validated in main). JSON export gains settings; import applies them when present; **replace-mode import rejected** (merge-by-dedup cannot wipe a library by accident). Stats potential relabeled to stated-caps wording. Packaging: timeboxed electron-builder spike — adopted only if a `--dir` build works trivially with the native dep, otherwise deferred with recorded reasons.
- **Alternatives considered:** License Apache-2.0 / all-rights-reserved (user chose MIT); per-source toggles stored in a JSON file (second source of truth — settings table already exists); shipping an installer sight-unseen (native-module packaging is exactly where silent breakage hides — spike first).
- **Outcome:** ✅ Done — Sources panel (per-source toggles persisted in settings, last-run/+new/error from `scraper_logs`, scheduler next-run line), settings included in JSON export/import (merge-by-dedup; replace-mode rejected), stats relabeled to stated-caps wording, MIT LICENSE + `license` field, electron-builder adopted after spike (`dist:dir` builds a 239MB unpacked exe; packaged exe CDP-launched successfully against the shared DB with native module unpacked). Verified: 126/126 tests; live CDP matrix — source toggle off→on persisted (DB row confirmed true), all-10-source refresh idempotent except 1 genuinely new Steam special that also fired a deduped expiry notification. Audit grew with builder adoption (16 total: tar high + builder-transitive moderates, all build-time; runtime surface unchanged).
- **Commits:** `47ab2f9` backend, `1c31102` ipc, `4d29e1b` ui, `708143b` packaging, `7bcbd9e` style
- **Lesson / follow-up:** Phase 2 retrospective below; tag `v0.2.0` at close-out.

### Phase 2 retrospective (2026-12-14)

- **What held:** Registry + scheduler made 10 sources boring (add definition, toggle, done); D7 gate kept Epic out on evidence while Steam/settlements got in on theirs; notifications dedupe worked first-episode (9 Steam expiries once, silent thereafter).
- **What's next debt:** installer (nsis) + code signing + icon; notification digest batching (9-toast burst); audit majors cycle (electron-builder transitives); probability priors are educated guesses until per-item/user data exists (Phase 3); FR/CFPB/news sources are unscored info — value is deadlines, not ranking.

## 2026-12-14 — Sprint 10 planning: scoring/dedup v2

- **Why:** v1 ignores payout certainty and risk (a $50 airdrop at risk 4 ranked like certain cashback), and canonical URLs still carry tracking params that defeat exact dedup.
- **Decision:** Score = `(reward × probability) / (time × difficulty × risk)` with **category priors** as probability (documented table in scoring.ts; no schema field, no invented per-item data), **v1 fallback when risk is unspecified (0)** so legacy unscored-by-risk items keep ranking, same null guards as v1 otherwise. Country preference (existing setting) becomes a sort tiebreak only — never a filter. Dedup v2: strip `utm_*`/fbclid/gclid/etc. and sort query params in URL normalization; fuzzy title similarity (token Jaccard ≥ 0.85, same source) *flags* possible duplicates in load summaries for later UI review — auto-drop remains exact-canonical only.
- **Alternatives considered:** Per-item probability column + editor now (Phase 3 personalization; schema/UI churn mid-sprint); source-trust priors (category is the payout-certainty axis users understand); auto-merging fuzzy titles (FR live evidence: distinct documents share generic titles — auto-merge would drop real items, the Sprint 3 bug in new clothes); expiry-urgency score boosts (kept in sort/sections instead of distorting score).
- **Outcome:** ✅ Done — scoring v2 (category priors: Cashback/Coupon .9 … Airdrop .4, Class Action .45; risk denominator; v1 fallback when risk unspecified), URL canonicalization (tracking params stripped, query sorted), fuzzy-title flagging in load summaries (Jaccard ≥ .85 same-source, inserted anyway), country-preference tiebreak in engine/hook/selectors/App. Verified: 123/123 tests; live launch rescore updated exactly 8 seed scores (CDP DOM confirms card offer 7.50 → 6.75).
  - **v1→v2 comparison (seed samples):** credit-card cashback 7.50→6.75 (×.9 prior), bank bonus 3.33→2.83 (×.85), survey 0.20→0.13 (×.65), class action 0.22→0.05 (×.45 ÷risk2), crypto airdrop 0.56→0.06 (×.4 ÷risk4). Ranking now punishes risky/uncertain payouts as intended; unscored-by-risk items unchanged via fallback.
- **Commits:** `340a7da` scoring v2, `5ebb10d` dedup v2, `753c049` country tiebreak
- **Lesson / follow-up:** Stats "potential reward" now sums mutually-exclusive Energy.gov caps ($62,339.85 headline) — relabel or cap it in Sprint 11. Next: Sprint 11 Phase 2 release (source toggles/last-run UI, scheduler status, packaging spike, license D4, tag `v0.2.0`).

## 2026-12-14 — Sprint 9 planning: source wave 2 + D7 reviews (Epic deferred)

- **Why:** Reach the architecture's 10+ source target under Sprint 9's stricter gate (clearly-allowed public surfaces only), including the user's free-games idea evaluated on evidence.
- **Per-source reviews (live-checked 2026-12-14):**
  - **CFPB newsroom RSS** — verified feed `consumerfinance.gov/about-us/newsroom/feed/` (official syndication); robots broadly allows (Sprint 8 check). Generic RSS parser.
  - **IRS newsroom (HTML list)** — no RSS exists (confirmed Sprint 8); index page anchors verified live (release titles/dates); robots allows `/newsroom/` (search/login paths untouched). List parser, nav links excluded.
  - **Federal Register (Treasury, agency 497)** — same verified API/robots as Sprint 3; second factory configuration, overlaps deduped by URL against the IRS feed.
  - **Steam specials** — store robots allows `/api/` (only share/widget/account paths blocked); anonymous featured-categories JSON verified live (specials carry discount %, prices in cents, `discount_expiration`). Public GET only; purchase/claim always by user. Yellow-benign under D7: official storefront JSON, no scraping of user/login surfaces.
  - **Class actions (official sites)** — Upgrade (`upgradewebsitesettlement.com`, court-authorized, claim deadline 2027-01-22; no robots.txt ⇒ no restrictions) and RealPage (`realpagerentalsettlement.com`, robots Allow:/ except `/_error/`; claim deadline 2027-01-29). Primary sources only; aggregators skipped.
  - **Epic Games free games — DEFERRED:** collection page returns 403 to our polite UA; the working promotions JSON is an undocumented storefront backend (`store-site-backend-static.ak.epicgames.com`). That is not "clearly allows" under Sprint 9's gate, so no Epic scraper ships. Revisit only if Epic publishes an official feed/API/permission. (User's free-games notification goal is partially served meanwhile by Steam specials + expiry alerts.)
- **Decision:** Reusable parsers first (generic RSS via curated-runner override, newsroom list, Steam JSON, FR factory source-id option), then five registry definitions → 10 total. Every source fixture-tested; live run manual-only via CDP poll.
- **Outcome:** ✅ Done — generic RSS parser + IRS newsroom list parser + Steam featured-JSON parser (all reusing the curated runner: robots, conditional GET, per-page failure collection), Federal Register factory gained source-id/agency options, registry now **10 definitions**. Verified: 116/116 offline tests; live CDP refresh — Treasury fetched 20/inserted 16 (4 IRS overlaps deduped), CFPB RSS 25/25, IRS newsroom 10/10, Steam 10/10, class actions 2/2, all wave-1 sources idempotent duplicates. DB direct check: 123 opportunities across 11 source labels (seed + 10 scrapers). First Steam fetch fired 9 expiry notifications (every special expires within 2–3 days) — deduped correctly, but bursts like this argue for a digest mode (Sprint 10/11 follow-up).
- **Commits:** `81d80d2` RSS/newsroom parsers, `31622e7` wave-2 sources, `f262eee` style
- **Lesson / follow-up:** "Works when fetched" ≠ "allowed" — Epic is the canonical example; evidence (403 + undocumented endpoint) decided deferral, not enthusiasm. Steam specials partially serve the user's free-games goal (expiry alerts included); Epic stays deferred pending an official feed/permission. Next: Sprint 10 scoring/dedup v2.

## 2026-12-14 — Sprint 8 planning: source wave 1 + D7 reviews

- **Why:** One source (Federal Register notices, unscored) isn't a discovery product yet; wave 1 adds actionable benefit/credit/rebate pages behind the same interface.
- **Parser decision (D10 resolved):** cheerio for main-process HTML parsing (mature selector engine, forgiving parser, TS types; bundle cost irrelevant outside the renderer). No hand-rolled HTML parsing.
- **Per-source D7 reviews (robots verified live 2026-12-14 unless noted):**
  - **USA.gov** — `*` allows content, `Crawl-delay: 10` honored via policy-driven rate limit (3 curated pages: SNAP, housing help, utility-bill help; apply happens at state offices — we link out).
  - **IRS** — public pages allowed; search/login/download paths disallowed and never fetched (3 curated credits pages: EITC, Child Tax Credit, clean-vehicle/energy credits).
  - **Energy.gov** — generic allow for content (search/login/core blocked in robots); `/save/home-upgrades` carries per-appliance amounts → appliance-level parser, reward = largest $ cap stated.
  - **EnergyStar** — generic allow (named AI bots blocked, MoneyOS falls under `*`); rebate *finder* itself is a zip-code JS tool, so only its landing page is curated (user enters zip themselves). Search paths never fetched.
  - **Class-action settlement sites — deferred to Sprint 9:** per-case domains each need current-open-settlement research + their own review; the generic curated parser supports adding them later.
- **Decision:** Generic curated-page scraper (config titles, h1/meta/section extraction, opportunistic deadline regex) reused by USA.gov/IRS/EnergyStar; one source-specific parser (Energy.gov appliances). All sources sequential, robots-checked, kill-switchable via registry settings, fixture-tested offline.
- **Outcome:** ✅ Done — cheerio curated-page scraper (config titles, meta/paragraph descriptions, eligibility sections, opportunistic deadlines; robots per origin, conditional GET per URL, per-page failures collected) + Energy.gov appliance parser; registry now 5 sources. Verified: 110/110 offline tests; live CDP manual refresh — USA.gov 3 + IRS 3 + EnergyStar 1 inserted, Energy.gov first yielded 1 generic item until its USWDS accordion structure (`aria-controls` panels) was parsed (`1c8ade7`), then fetched/inserted 24 appliances; second run all-duplicates. DB direct check: 60 opportunities (seed 8, FR 20, USA 3, IRS 3, Energy.gov 25 incl. 1 pre-fix generic item, EnergyStar 1), every run in `scraper_logs`. Audit: cheerio adds 4 moderate `css-what` advisories (our selectors are hardcoded; remote input is HTML, not selectors) — total 5 (4 moderate + tar high).
- **Commits:** `f1d3406` curated parser, `b6259d6` wave-1 sources, `e4ea667` style, `1c8ade7` fix(energy accordion)
- **Lesson / follow-up:** Verify selectors against the live DOM at kickoff *and* first run — fetched-count logs caught the accordion mismatch immediately. Settlement sites + free-games (Epic/Steam) remain Sprint 9 candidates, each behind its own D7 review. Next: Sprint 9 wave 2 toward ≥10 sources.

## 2026-12-14 — Sprint 7 planning: notifications & expiry alerts

- **Why:** With scheduling live (Sprint 6), value arrives while the app sits closed — the user should hear about new scored finds and ≤7-day expirations without opening it.
- **Decision:** Pure selection service in backend (`new-scored` from a run's insertions, `expiring-soon` from open items), deduped by fingerprints in `notifications_log` (migration v5) so unchanged refreshes stay silent and toggling off claims nothing (alerts can still fire after re-enable). Display is main-process only (Electron `Notification`, click focuses); renderer has no notification access. Toggle defaults **on**, threshold fixed 7 days (v1), alerts only after refresh runs (manual or scheduled) — never at bare startup.
- **Alternatives considered:** Renderer-side `Notification` API (needs permission dance + focus hacks; main is the natural owner); per-item alert rules (Phase 3 material); email/push (violates local-first).
- **Outcome:** ✅ Done — backend selection service (new-scored insertions + ≤7d open expiries), fingerprint dedupe in `notifications_log` (migration v5; new-scored per id, expiring per id+date), settings toggle (default on, claims nothing while off), main-process display (click focuses window) wired into the shared scheduler/manual execute path, SettingsPanel checkbox. Verified: 103/103 tests (selection, dedupe silence on unchanged refresh, toggle-off-then-on eligibility); Electron CDP on the real DB migrated to schema v5 and logged `notifications: 0 sent` on both unchanged manual refreshes — correct silent behavior, display callback itself covered by unit tests.
- **Commits:** `ed385ea` backend, `7de336e` electron display, `51b1bb1` ui toggle, `43f9c05` style
- **Lesson / follow-up:** Free-games idea from Sprint 6 kickoff remains parked for Sprint 8/9 D7 reviews — notifications will make those sources more valuable when they land. Next: Sprint 8 source wave 1 (HTML parser spike + per-source reviews).

## 2026-12-14 — Sprint 6 planning: upgrades + scheduler foundation

- **Why:** Electron 37/Vitest 3 carry the known audit residual, and the frequency setting is still a placeholder. Both block trustworthy Phase 2 source work.
- **Decision:** Upgrade in isolated, separately-verified steps — Vitest 5.1.2 first, then Electron toward latest (45.7.0 at kickoff; @electron/rebuild 4.2.1, better-sqlite3 bumped if its prebuilds require it), falling back only on evidenced rebuild/launch failure. Then source registry (all scrapers defined once, per-source enabled setting) + scheduler (pure due-calculation; main timer; run-on-launch-if-due from `scraper_logs`; no overlaps; manual default unchanged; manual IPC and scheduled runs share one guarded path).
- **Parked idea (user, 2026-12-14):** free-games notifications (Epic Games free promotions, Steam specials/free weekends). Recorded as a Sprint 8/9 source candidate only — storefront collection terms differ per store and need individual D7 reviews; official RSS/API surfaces preferred over page scraping. No Sprint 6 work.
- **Outcome:** ✅ Done — Vitest 5.1.2 first (88/88 green immediately, jsdom env unchanged), then Electron 45.7.0 + @electron/rebuild 4.2.1 + better-sqlite3 13.2.0 (kept in runtime dependencies after an npm misfile into devDependencies was caught and fixed); native rebuild and CDP dashboard launch pass on Electron 45. Audit 6→1: sole residual is `tar` (high) transitive via @electron/rebuild→node-gyp@12 — dev/build-time only, non-force `npm audit fix` cannot move it; revisit when node-gyp/rebuild releases allow. Registry + per-source enable setting + RefreshScheduler (pure due math, overlap join, run-on-launch-if-due, manual default) wired so manual IPC and scheduled runs share one guarded path; frequency changes reschedule live. Verified live: manual mode produces no startup run; manual refresh clicks fetch 20 / insert 0 (idempotent).
- **Commits:** `504de2b` Vitest 5, `bceb04b` Electron 45, `c78c602` registry+scheduler, `3154c5a` main wiring
- **Lesson / follow-up:** Major upgrades land one at a time with the full suite + CDP launch between them — never bundle Electron+Vitest in one commit. Free-games (Epic/Steam) idea stays parked for the Sprint 8/9 source discussion with per-store D7 reviews. Next: Sprint 7 notifications.

## 2026-12-14 — Phase 2 planning: Sprints 6–11

- **Why:** `v0.1.0` shipped Phase 1; architecture Phase 2 (10+ sources, notifications, background updates, dedup/scoring v2) was a parking-lot row. This entry converts it into scoped sprints with gates, per the roadmap rule (amend roadmap + worklog before new-phase work).
- **Decision:** Six sprints in dependency order — **6:** Electron/Vitest majors + audit residual + source registry + scheduler foundation (frequency setting becomes real; default manual) → **7:** local notifications/expiry alerts with dedupe log → **8:** source wave 1 (EnergyStar curated pages, USA.gov benefits respecting crawl-delay 10, IRS credit pages, official settlement sites; HTML-parser spike D10) → **9:** source wave 2 to ≥10 live sources, commercial only where ToS clearly allows (stricter D11 gate) → **10:** scoring v2 (probability/risk, unspecified-risk falls back to v1) + dedup v2 (tracking-param canonicalization, conservative fuzzy titles) → **11:** per-source toggles/last-run UI, import/export polish, packaging spike, license decision (D4), tag `v0.2.0`. Import/export core already shipped in Sprint 5, so Phase 2 only polishes it.
- **Alternatives considered:** Sources-first (rejected: piles new main-process surface onto an old Electron with known audit debt, and scheduling touches every scraper anyway); notifications before scheduler (alerts would only fire on manual refresh — weak value); one mega "10 sources" sprint (review/fixture load too spiky to verify honestly); upgrading dependencies at the *end* (risk lands on the release sprint instead of the first).
- **Outcome:** Planned only — no code changes. Sprint 6 is next when given the go-ahead; Sprints 7–11 get refined at their own kickoffs (especially per-source D7 reviews in 8–9 and the probability model in 10).
- **Commits:** _pending — this docs commit_
- **Lesson / follow-up:** Phase 1's pattern held: plan in roadmap+worklog first, verify live at kickoff, fixture-test everything. Carry D4 (license) to the Sprint 11 decision point at the latest.

## 2026-12-14 — Sprint 5 planning: settings, backup/import, Phase 1 release

- **Why:** Phase 1 needs user-owned data habits (backup/export) and persisted preferences before calling v0.1.0 done.
- **Decision:** Settings table (migration v4) + typed service; theme applied via CSS variables (`data-theme`), currency threaded into formatters, country/frequency persisted (frequency is a Phase-2 placeholder — manual refresh stays). Backup = `VACUUM INTO` snapshot (consistent, WAL-safe, overwrites); JSON export/import preserves ids' data fields via the normalizer/loader (timestamps refresh, scores recomputed — documented, not silent). Native dialogs in main; all payloads validated. `npm audit fix` non-force only, re-verify after.
- **Alternatives considered:** File-copy backup (WAL inconsistency risk); storing settings in a JSON file (two sources of truth); background scheduler now (Phase 2, explicitly out).
- **Outcome:** ✅ Done — settings table/service (migration v4, sanitized defaults), SettingsPanel (theme applied via CSS variables, currency threaded through formatting, country/frequency persisted), VACUUM backup + JSON export/import (round-trip and restore proven in tests; import preserves statuses/source, refreshes timestamps, recomputes scores). Verified: 88/88 tests, typecheck/lint/build green; Electron CDP — settings render, theme light→dark persisted (DB row confirmed, schema v4 on the real database). `npm audit fix` (non-force) changed nothing: residual 6 vulns (1 moderate, 3 high, 2 critical) are dev/build tooling — Vitest/tinypool and Electron 37 need breaking majors (Vitest 5 / Electron 45). Accepted for local v0.1.0 use (no network listener, no accounts); **revisit before any wider distribution.**
- **Commits:** `477bff6` backend, `b58a32e` ipc, `64b9202` ui, `8f01118` style
- **Lesson / follow-up:** Phase 1 retrospective below; tag `v0.1.0` at close-out.

### Phase 1 retrospective (2026-12-14)

- **Architecture held:** adding the Federal Register scraper needed no UI/DB changes; scoring v1 landed with no schema change; renderer never gained DB/Node access. The modular boundaries in `architecture.md` paid off exactly as designed.
- **Verification beat assumptions, three times:** blank window was a `file://` asset-base bug (jsdom tests couldn't see it — CDP DOM checks now standard); generic FR titles broke title-dedup live (URL-primary fixed it, migration v3); guessed RSS URLs were dead (live-verify-before-allowlist is now protocol, D7).
- **Known debt carried into Phase 2:** dependency majors for audit (Electron/Vitest), FR notices are unscored/low-$ (richer sources need per-source D7 reviews), no background scheduler/notifications/packaging-or-signing, license D4 still open, country/frequency settings are preferences/placeholders until Phase 2 personalization/scheduling exist.

## 2026-12-14 — Sprint 4 planning: dashboard UI

- **Why:** Engine/search/status exist backend-only; the user needs the actual decision surface ("highest-value opportunity right now").
- **Decision:** Single-page dashboard, no router. Sections (Today's Best, Highest Reward, Quickest Money, Expiring Soon, Recently Added, Completed) derived client-side from Engine results via pure selector functions (unit-tested); main feed uses `searchOpportunities` IPC with the Sprint 2 filter shape (now a shared type in `shared/ipc.ts`); status changes via validated `set-status` IPC (enum-checked in main). Official links open in the system browser via `shell.openExternal` (https only, in-app windows denied). Renderer keeps zero DB/Node access.
- **Alternatives considered:** Router/pages split (premature — one surface this sprint), server-side section queries (Engine already returns scored/sorted sets; local data is small), in-app BrowserView for official pages (cookies/popups/ToS surface — link-out is the D7-consistent choice).
- **Outcome:** ✅ Done — shared `OpportunityFilter` + validated `search`/`set-status` IPC (enum/type sanitized in main; https-only external links via `shell.openExternal`); dashboard with stats row, FilterBar (keyword/category/source/status/expiry/min-reward/sort), six sections derived by pure selectors, filterable scored feed, details panel with official-page link-out; format/selector/component/dashboard tests. Verified: 78/78 green; Electron CDP over the real DB — sections/stats render (28 open, 8 scored, $593 potential, FR unscored correctly absent from Today's Best), details open, Favorite→Reopen round-trips and restores status.
- **Commits:** `eef870e` feat(ipc), `48bc6e8` feat(ui), `bc63f64` style
- **Lesson / follow-up:** Keep CDP DOM+interaction verification per sprint (Sprint 2 blank-window lesson). Next: Sprint 5 — settings (theme/country/currency/frequency placeholder), DB backup/export + import/export round-trip, full pass, tag v0.1.0. Also revisit `npm audit` dev-tooling vulnerabilities before packaging.

## 2026-12-14 — Sprint 3 planning: polite fetch layer + Federal Register pilot

- **Why:** First real source, under the D7 protocol — prove the scraper interface (new source ≠ UI/DB changes) without hammering anyone or touching live sites in tests.
- **Kickoff verification (live, read-only):** federalregister.gov `robots.txt` allows `/api/v1/*` for `*` (disallows only search/auth/my paths; no crawl-delay → our floor applies). API default JSON verified (results carry title/type/abstract/html_url/publication_date/agencies); `fields[]` selection returned 400, so we use default fields and read `comments_close_date`/`effective_on` opportunistically when present.
- **Decision:** Three layers — robots parser + cached policy fetcher (fail-closed if robots unreachable except a clean 404 = no restrictions) · polite HTTP client (honest UA, per-host rate limit, conditional GET, typed errors on 403/429/5xx with Retry-After) · per-source parser (pure, fixture-tested). `scraper_logs` as migration v2 now (cheap, and manual-refresh observability matters). Manual refresh only; Electron rebuild/CDP live check at close-out, button-triggered by the user in the real app too.
- **Alternatives considered:** RSS endpoint instead of JSON API (same data, worse structure — JSON wins); generic crawler framework (overkill, violates allowlist-only); headless browser (red/yellow, out of scope).
- **Outcome:** ✅ Done — robots parser/cache (fail-closed, 404=allow-all), PoliteHttpClient (UA, per-host serialized rate limit ≥ crawl-delay, conditional GET, timeout, typed 403/429/5xx + Retry-After), Federal Register parser+scraper (IRS agency 254, 20 newest, Tax/Government mapping, own-words truncated abstracts, opportunistic deadlines), sequential runner, `scraper_logs` (migration v2), IPC `scrapers:run` + Refresh button + rescore-on-refresh. Verified: 59/59 offline tests; live CDP run — first click HTTP 503 (surfaced in UI + logged, no crash), retry fetched 20. **Dedup correction (migration v3, `3be880a`):** live payload proved distinct FR documents reuse generic titles, so source+title hard-dedup dropped 2 real docs; dedup is now URL-primary (title fallback only when URL-less) — re-refresh inserted exactly those 2, next refresh inserted 0. DB checked directly: schema v3, 28 rows (20 FR + 8 seed), all runs in scraper_logs.
- **Commits:** `4cd48df` polite layer, `b79c9ae` FR source+runner+logs, `4a11ccc` IPC refresh, `c48fa4b` style, `3be880a` fix(dedup), `cc595e5` style
- **Lesson / follow-up:** Verify fields/robots live at kickoff — docs drift. Server 503s happen; manual retry + visible errors beat automatic retry storms. FR items are notices (reward unspecified, unscored) — value is deadlines/discovery; richer $ sources (EnergyStar) come in Phase 2 after their own D7 review. Next: Sprint 4 dashboard UI over the Engine.

## 2026-12-14 — D7 resolved: automation policy + Sprint 3 pilot source

- **Why:** Before any scraper work, define what Money OS may automate ("does it for us, we are the driver") without abusing ToS.
- **Decision — the line:** *Automate discovery + guidance; the human executes participation.*
  - **Green (build freely):** fetch public RSS/APIs/robots-allowed pages; change-detection, dedup/score/alerts (Sprints 1–2); deep links to official pages; checklists from public requirements; local worksheet the user transcribes; copy-packet to clipboard; local status tracking; facts stored in our own words + canonical link.
  - **Yellow (per-source worklog review first; ambiguous ⇒ no):** static promo HTML where robots *and* ToS both allow automated collection; browser assists that stop before submit; aggregator RSS/API (prefer primary source).
  - **Red (never):** account creation, claim/submit/complete tasks, purchases; captcha/bot-evasion (UA spoofing, proxies, fingerprint stealth); logged-in/paywalled/geo-restricted access; ignoring robots/crawl-delay; rapid/retry-storm fetching; storing site credentials; wholesale copying of page content/images.
- **Decision — Sprint 3 pilot:** government feed/API first. **Federal Register** official API/RSS (`/api/v1/documents.rss`, agency filter; IRS agency id 254 via `/api/v1/agencies`; no key required) behind the scraper interface, manual refresh only. EnergyStar curated rebate pages next; bank/card promo scraping last (highest ToS variance). Per-source protocol is Sprint 3 scope: fetch/parse robots.txt per host (cached TTL), honest `MoneyOS/0.1` UA, allowlist only (no generic crawling), rate ≥ crawl-delay, conditional GET, stop on 403/429/captcha, public GET only, fixture tests (never live), per-source kill switch + fetch logging, robots/ToS note recorded here before enabling.
- **Verified 2026-12-14 (live checks):** USA.gov robots allows broadly with `Crawl-delay: 10`; IRS.gov allows public pages (search/login/downloads disallowed) **but has no RSS feed** (HTML index only — earlier "IRS RSS" assumption corrected); Energy.gov/EnergyStar generic-allow public pages (EnergyStar also blocks named AI bots e.g. ClaudeBot — per-source UA rules are real); CFPB broadly allows; FTC has no robots.txt; Microsoft broadly allows info pages (Rewards participation stays red). Guessed FTC/DOL feed URLs failed (404/403) — **lesson: verify every feed live with our UA at Sprint 3 kickoff; never hardcode stale third-party feed lists.**
- **Alternatives considered:** Full participation automation (rejected — ToS/ban risk, contradicts `architecture.md:13`); bank/card promo page pilot (deferred — ToS variance); IRS Newsroom RSS (does not exist).
- **Outcome:** Policy approved by user 2026-12-14; D7 resolved; Sprint 3 scope refined in `sprint-roadmap.md`. No scraper code yet.
- **Commits:** _pending — this docs commit_
- **Lesson / follow-up:** Robots-allowed ≠ ToS-allowed; honor both, and re-verify per source. FR documents will often have unspecified reward (score stays null) — honest data over invented scores.

## 2026-12-14 — Sprint 2 planning: scoring, engine, search — and the blank-window bug

- **Why:** Sprint 2 adds ranking/trust on top of Sprint 1 data. Kickoff also surfaced a real bug: the Electron window was blank/dark (`80ae62c`).
- **Blank-window diagnosis:** CDP DOM inspection (`--remote-debugging-port`, `Runtime.evaluate`) showed `innerText=""`, zero loaded resources, while preload/DB/seed were healthy. Root cause: Vite emitted absolute `/assets/...` URLs, which under `file://` resolve to `C:\assets\...` — JS/CSS never loaded, leaving only the window background color. Fix: top-level `base: './'` in `vite.config.ts` (note: `base` is **not** a `build.*` option). Re-verified via CDP: full content + 8 opportunities render. Lesson: jsdom/Vite-dev smoke tests can't catch `file://` packaging bugs — keep a CDP/DOM launch check per sprint.
- **Decision (scoring/search):** v1 `score = reward / (estimatedMinutes × difficulty)`; `null` (unscored) when reward/time/difficulty ≤ 0 — never divide by zero, never score a $0 reward. Scores computed on read; `rescoreAll` persists changed-only snapshots into the `score` column. Filters treat `0` as unspecified: field bounds exclude unspecified values. Expiry window is relative to an injectable `now`.
- **Alternatives considered:** Persist-score-on-every-write (stale risk, writes on reads); defaulting missing difficulty at normalization (rejected in Sprint 1 — unspecified stays unspecified).
- **Outcome:** ✅ Done — `scoreOpportunity` v1 with null-unscored guards; Engine `searchOpportunities` (keyword/category/source/country/status, reward bounds, unspecified-aware time/difficulty/risk bounds, expiry windows vs injectable clock, minScore, score-desc/nulls-last sort), `setOpportunityStatus` (persisted, verified after DB reopen), `rescoreAll` changed-only snapshots; main rescores on startup. Verified: 37/37 tests, typecheck/lint/build green, Electron CDP launch renders DOM and logs `8 scored, 0 unscored`.
- **Commits:** `80ae62c` fix(renderer) blank window, `3b7372c` feat(engine), `9447d06` feat(electron) rescore-on-startup, `08edfef` style
- **Lesson / follow-up:** Title/stderr checks do not prove a UI renders — inspect the DOM. Next: Sprint 3 — one real public source behind the scraper interface (fixture tests, manual refresh, idempotent). D7 driver-in-loop discussion is due before that scraper/UI work.

## 2026-12-14 — Sprint 1 planning: model, DB, normalization, seed

- **Why:** Sprint 0 proved the shell; now the domain core — one standard Opportunity shape persisted, normalized, deduplicated — so Sprint 2 (scoring/filter) and Sprint 3 (one scraper) have something real to work on.
- **Decision:** Versioned migrations tracked in a `_migrations` table (Sprint 0 DBs carry meta v1 without an opportunities table, so meta alone can't gate); dual-key dedup (**normalized URL or source+title**, DB unique indexes backstop the pre-check); normalization keeps unknown numeric fields at `0` (unspecified — Sprint 2 scoring treats 0 as unscored rather than inflating scores); seed/manual loader is idempotent and collects per-item failures instead of aborting. Raw list via IPC only (UI is Sprint 4).
- **Alternatives considered:** URL-only dedup (misses same offer reposted under tracking URLs with no URL change of identity… dual-key is stricter); defaulting missing difficulty to medium (arbitrary — `0`/unspecified is more honest); seeding from the UI (schema would leak into renderer).
- **Outcome:** ✅ Done — opportunities table via migration v1 (`_migrations` tracker), dual-key dedup with DB unique indexes, normalizer (aliases, currency parsing, category canonicalization, URL normalization, documented defaults, throw only on missing title), idempotent seed (8 sample items) + manual JSON loader with per-item failures, `opportunities:list` IPC + raw list in renderer. Verified: 24/24 tests, typecheck/lint/build green; real Electron launch migrated the Sprint 0 DB and seeded 8 rows (checked via SQLite directly).
- **Commits:** `7b3f300` feat(db), `d496841` feat(seed), `f890674` feat(ipc), `f8b5dc3` style
- **Lesson / follow-up:** Clock injection (`now`) in normalization keeps tests deterministic. Next: Sprint 2 scoring v1 (0 = unscored) + Opportunity Engine filters/status — repository currently has list-by-status only, no update-status yet.

## 2026-12-14 — Sprint 0 complete: scaffold

- **Why:** Later sprints need a runnable shell; D1–D3/D5/D6 resolved from the environment inventory (`3045bc5`).
- **Decision:** TypeScript everywhere; Vite renderer; `tsc` + esbuild build for Electron (preload **bundled** — sandboxed preloads cannot `require('../shared/ipc')` relatively, so `sandbox: true` needs esbuild); better-sqlite3 with a meta table only (opportunities schema is Sprint 1); minimal typed bridge `db:ping`; CSS Modules, dark by default; Vitest + ESLint flat + Prettier.
- **Alternatives considered:** electron-vite (extra magic; manual build is transparent at this size), Drizzle (never used), `node:sqlite` (experimental).
- **Outcome:** ✅ `typecheck`/`lint`/`test` (4/4: DB unit + App smoke) / `build` green; Electron launched — window "Money OS", no stderr, `money-os.db` created in `%APPDATA%\money-os`. Acceptance caveat: fresh `npm install` needs one `npm run rebuild:electron` before `npm start` (Node ABI 137 ≠ Electron 136); tests run pre-rebuild or after `npm run rebuild:node`.
- **Commits:** `ba8641b` feat(scaffold): Sprint 0 Electron+React+TS+SQLite skeleton
- **Lesson / follow-up:** Sandboxed preload ⇒ bundle it. Native-module ABI is a per-target build, not per-install — the rebuild pair (`rebuild:node` / `rebuild:electron`) is now documented in README, and `rebuild:electron` is scoped+forced (`-f -w better-sqlite3`) because a plain rebuild silently skipped after `npm rebuild` restored a newer-stamped Node prebuild. `npm audit` showed vulnerabilities in dev tooling — revisit before packaging (Sprint 5), do not `audit fix --force` blindly.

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
