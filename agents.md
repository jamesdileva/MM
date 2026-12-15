# agents.md — Working agreement for AI agents (and humans)

Applies to anyone/anything editing this repo. Read this + `architecture.md` before writing code.

## Source-of-truth hierarchy

1. `architecture.md` — vision, modules, schema, phases. If code and this file conflict, stop and flag it; do not silently diverge.
2. `sprint-roadmap.md` — what is in scope now, sprint acceptance criteria, Definition of Done.
3. `worklog.md` — the *why*: decisions, alternatives rejected, problems, lessons.
4. `readme.md` — public overview; keep it accurate but high-level.
5. Git history — the *what/list*: what changed, commit by commit. Never duplicate diffs into the worklog; link commit hashes instead.

## Non-negotiable product/architecture constraints

- **Local-first:** no accounts, no cloud backend, no required subscription, no telemetry-by-default. SQLite only; user owns all data.
- **Legitimate discovery only:** Money OS surfaces/scores opportunities. Never build automation that participates in promotions on the user's behalf or bypasses platform rules/ToS. Automation scope = `worklog.md` D7 (green/yellow/red): discovery+guidance automated, participation always by the user; every source needs a recorded robots+ToS review before allowlisting.
- **Modular boundaries:**
  - Adding a scraper must not require changing the UI.
  - Adding/changing a scoring algorithm must not require changing the database schema.
  - Scrapers normalize into the standard Opportunity object (see `architecture.md` § Module 3 / Database Design) before anything downstream touches them.
- **Electron security:** `contextIsolation: true`, `nodeIntegration: false` in renderer, sandbox where possible, preload exposes a minimal typed IPC bridge, validate every IPC payload in main. Renderer never gets raw Node/SQLite access.
- **No secrets in repo:** Phase 1 needs none. If a future source needs a key, it lives in local config / env (gitignored), never committed. Stop and ask before adding any credential handling.
- **Dark mode by default** (per architecture).

## Sprint workflow (every sprint, no exceptions)

```text
1. PLAN + SCOPE     → update sprint-roadmap.md (goal, in/out scope, acceptance criteria),
                      add worklog.md entry: why this sprint, alternatives, risks
2. IMPLEMENT + TEST → small Conventional Commits; tests per sprint criteria; verify locally
3. COMMIT + PUSH    → finish sprint: update worklog (outcome, commit hashes, lessons),
                      ensure tree clean, push to origin/main
```

- Work on the sprint in `sprint-roadmap.md` marked *Active*. Do not pull Phase 2+ work into Phase 1 sprints without amending the roadmap + worklog first.
- Scope changes mid-sprint: amend roadmap + worklog *in the same commit* as the code change that needs it.
- `worklog.md` is the *why*, git is the *what*: every sprint gets a worklog entry before it is called done; the entry references commit hashes, it does not paste diffs.
- Do not commit or push unless explicitly asked for that sprint close-out. When in doubt, finish the work, verify, and report what would be committed.

## Conventions

- **Commits:** Conventional Commits — `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:` (e.g. `feat(scoring): add v1 reward/time/difficulty score`). One logical change per commit.
- **Branching:** trunk-based on `main` for this solo project; use a short-lived `feat/<sprint>-<slug>` branch only if a sprint is risky/large, and merge before sprint close-out.
- **Code:** prefer TypeScript in `shared/` types/interfaces so main and renderer agree on the Opportunity shape. Never redefine the Opportunity object in two places — one definition in `shared/`, imported everywhere.
- **Database:** schema changes via migrations, never by editing a live `.db` file by hand. `.db` files are never committed (see `.gitignore`).
- **Scoring:** v1 is `reward / (time × difficulty)`. Guard against zero/negative time or difficulty — clamp or treat as unscored, never divide by zero (covered by tests).

## Testing expectations

- Each sprint's acceptance criteria in `sprint-roadmap.md` define the required tests; a sprint is not done on "it runs on my machine".
- Minimum bars: pure logic (scoring, normalization, dedup, filters) gets unit tests; scraper parsers get fixture-based tests (saved sample HTML/JSON in, normalized objects out — never hit live sites in tests); DB layer gets tests against a temp SQLite file; UI gets at least a smoke render test per page added.
- Tests must run offline and deterministically (no live network, no wall-clock dependence).

## What "good" looks like for agents

- Small, focused diffs. Prefer editing existing files; create new files only when the architecture calls for them.
- Flag contradictions between `architecture.md`, the active sprint, and existing code instead of picking one silently.
- When a decision is genuinely open (see Sprint 0 in `sprint-roadmap.md`), record options in `worklog.md` and ask — don't guess-drive-by.
- Update docs in the same commit as behavior changes: README if user-visible, roadmap if scope changes, worklog always at sprint close.
- Verification before claiming done: run the sprint's tests, show output, check `git status` clean.

## Deliberately not created (yet) — and why

Best practice usually adds these; for a solo local-first Phase 1 they are folded in or deferred rather than creating empty ceremony files:

| File/concept | Decision |
|---|---|
| `CONTRIBUTING.md` | Folded into this file (`agents.md`) |
| ADR folder | Folded into `worklog.md` *Decisions* entries — one log, not two systems of record |
| `CHANGELOG.md` | Deferred until first tagged release; until then git log + worklog suffice. Revisit at Phase 1 release |
| `SECURITY.md` | Deferred: local-only app, no accounts/network listeners in Phase 1. Add before any release that scrapes with credentials (then likely never — see constraints) |
| `.env.example` | Only when a real env var exists (Phase 1: none) |
| GitHub issue templates | Optional later; `sprint-roadmap.md` is the backlog for now |
