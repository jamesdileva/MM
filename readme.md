# Money OS

> Local-first desktop app that discovers, aggregates, scores, and organizes legitimate money-making opportunities from across the internet.

**Status:** Planning — no code scaffolded yet. See [`sprint-roadmap.md`](sprint-roadmap.md) for the plan and [`architecture.md`](architecture.md) for the full technical design (source of truth).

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
| Frontend | React (TypeScript planned — Sprint 0 decision) | Dashboard, opportunity list, settings, analytics, charts |
| Backend | Node.js (in Electron main/preload boundary) | Scrapers, database, business logic, scheduling |
| Database | SQLite | Portable, zero-config, local-only |
| ORM/driver | Drizzle ORM **or** better-sqlite3 — Sprint 0 decision | See `sprint-roadmap.md` Sprint 0 |
| Styling | CSS Modules **or** Tailwind — Sprint 0 decision | Dark mode by default |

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

## Project structure (planned)

```text
money-os/
├── backend/        # api, services, scrapers, scheduler, scoring, models, database, utils
├── renderer/       # React UI: components, pages, hooks, context, services, styles
├── electron/       # main.js, preload.js
├── shared/         # constants, types, interfaces (shared by main + renderer)
└── docs/           # (architecture.md currently lives at repo root)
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

Not yet scaffolded. Sprint 0 (see `sprint-roadmap.md`) creates the Electron + React + Node + SQLite skeleton, resolves the open stack decisions, and adds test/lint/format tooling. Quickstart commands will be documented here once Sprint 0 lands — do not invent commands before then.

## Principles

Local-first · Modular (a new scraper never requires UI changes; a new scoring algorithm never requires DB changes) · Extensible (future modules plug in: AI, browser automation, notifications, analytics).

## License

TBD — decide before first public release (tracked in `worklog.md` open decisions). Not yet licensed; treat as all-rights-reserved until then.
