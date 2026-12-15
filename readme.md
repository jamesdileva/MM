# Money OS

> Local-first desktop app that discovers, aggregates, scores, and organizes legitimate money-making opportunities from across the internet.

**Status:** 🎉 All phases complete — `v0.7.1` (Phase 7 + optional local LLM assistant: toggle the Ollama-powered mode in the Assistant panel to get ranked, explained best-offer picks from your own data via localhost `llama3.1:8b`; off by default, deterministic fallback always available; 204 tests green, live-verified). The full architecture roadmap (§§1–7) is shipped; future work is polish and new gated sources. See [`sprint-roadmap.md`](sprint-roadmap.md) and [`architecture.md`](architecture.md) (source of truth).

## What it is / is not

Money OS answers one question: *"What is the highest-value opportunity I can act on right now?"*

- ✅ Discovery and decision support: find opportunities, score and rank them, track status.
- ✅ Local-first: no accounts, no cloud backend, no subscription. Your data lives in a local SQLite database that you own.
- ❌ Not automation of participation in promotions, and not bypassing platform rules.
- ❌ Not a replacement for work — it helps discover, evaluate, organize, and prioritize.

## Tech stack (planned)

| Layer | Choice | Notes |
|---|---|---|
| Desktop shell | Electron | Secure defaults: `contextIsolation` on, no `nodeIntegration` in renderer, validated IPC via preload bridge |
| Frontend | React + TypeScript + Vite | Dashboard, opportunity list, settings, analytics, charts |
| Backend | Node.js (in Electron main/preload boundary) | Scrapers, database, business logic, scheduling |
| Database | SQLite | Portable, zero-config, local-only |
| ORM/driver | better-sqlite3 (D2 resolved Sprint 0; Drizzle never used, may revisit) | Migrations land in Sprint 1 |
| Styling | CSS Modules (D3 resolved Sprint 0) | Dark mode by default |

Undecided items are tracked as open decisions in [`worklog.md`](worklog.md), not silently assumed.

## How it works (Phase 1)

```text
Internet sources ──► Scraper Engine ──► Normalization ──► SQLite
                                                            │
Electron UI ◄── Search/Filters ◄── Scoring ◄── Opportunity Engine
```

1. Scrapers collect public information (pages, RSS, public APIs) and normalize it into one standard Opportunity object.
2. Normalized results are deduplicated and stored in SQLite.
3. The Opportunity Engine loads, filters, sorts, and scores them.
   - Scoring v1: `score = reward / (time × difficulty)`
   - Scoring v2 (later): `score = (reward × probability) / (time × difficulty × risk)`
4. The dashboard surfaces today's best opportunities, highest reward, quickest money, expiring soon, recently added, and completed — with status tracking (Open / Completed / Ignore / Favorite).

Standard Opportunity fields: `id, title, description, category, reward/value, reward_type, estimated_time/minutes, difficulty, risk, country, requirements, expiration_date, url, source, tags, score, status, date_found/created_at, date_updated/updated_at`. Full schema in `architecture.md` § Database Design.

## Project structure

```text
money-os/           # repo root is the project root (decision D6)
├── backend/        # database/migrations, normalize, opportunities repo, seed, scoring v1, engine, settings, backup, scraperLogs, scrapers/ (robots, http, curatedPage, rss, newsList, steam, energyGov, federalRegister, registry, runner, scheduler) (+tests)
├── renderer/       # React UI: App.tsx dashboard, components/ (Card, DetailsPanel, FilterBar, SettingsPanel), hooks/, lib/ (format, selectors), styles/
├── electron/       # main.ts, preload.ts (bundled with esbuild for sandbox)
├── shared/         # opportunity.ts, ipc.ts — single source for types shared by main + renderer
└── architecture.md # design source of truth (repo root, not docs/)
```

## Documentation map

| Doc | Purpose |
|---|---|
| [`architecture.md`](architecture.md) | Source of truth: vision, modules, schema, phases 1–7 |
| [`sprint-roadmap.md`](sprint-roadmap.md) | Sprint plan/scope, Definition of Ready/Done, per-sprint cycle |
| [`worklog.md`](worklog.md) | The *why*: decisions, rationale, problems, lessons (git log is the *what*) |
| [`agents.md`](agents.md) | Rules for AI coding agents (and humans) working in this repo |
| `readme.md` (this file) | Overview and entry point |

## Getting started

Requires Node 20+ (developed on Node 24). All dependencies are project-local (nothing global):

```powershell
npm install
npm run rebuild:electron   # once after install: better-sqlite3 ABI must match Electron, not Node
npm start                  # builds renderer + main/preload, then launches Electron
```

Renderer-only dev (bridge unavailable in a plain browser — shows an "open in Electron" fallback): `npm run dev`. To run the Electron app against the dev server: `npm run dev` in one terminal, then `$env:ELECTRON_DEV_URL="http://localhost:5173"; npx electron .` in another (after a build so `dist-electron/` exists).

Verify (run **before** `rebuild:electron`, or restore Node ABI with `npm run rebuild:node` afterwards):

```powershell
npm run typecheck
npm run lint
npm test          # Vitest: DB unit tests (temp SQLite) + App smoke render
npm run build
```

The SQLite file (`money-os.db`) is created in Electron's `userData` dir (e.g. `%APPDATA%\money-os\` on Windows) — never committed.

## Your data & settings

Everything lives in the local SQLite database shown above — settings included (theme, country preference, currency, refresh cadence: manual/hourly/daily while the app is open, notifications on/off). After refresh runs, Money OS can raise local OS notifications for newly scored finds and items expiring within 7 days (deduped so unchanged refreshes stay silent). The Settings panel can:

- **Backup database…** — consistent single-file snapshot (`VACUUM INTO`); restore by replacing/pointing at that file.
- **Export JSON…** — all opportunities as portable JSON.
- **Import JSON…** — merges an export back in (dedup by canonical URL, statuses preserved, scores recomputed).

No accounts, no cloud, no telemetry. Deleting the app data directory deletes everything — backup first.

## Principles

Local-first · Modular (a new scraper never requires UI changes; a new scoring algorithm never requires DB changes) · Extensible (future modules plug in: AI, browser automation, notifications, analytics).

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Money OS contributors.
