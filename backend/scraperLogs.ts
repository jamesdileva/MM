import type Database from 'better-sqlite3';
import type { ScraperFailure, ScraperRunSummary } from '../shared/scraper';

interface ScraperLogRow {
  id: number;
  source_id: string;
  started_at: string;
  finished_at: string;
  fetched: number;
  inserted: number;
  duplicates: number;
  failures: string;
  not_modified: number;
  error: string | null;
}

export type ScraperLogEntry = ScraperRunSummary & { id: number };

function parseFailures(json: string): ScraperFailure[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is ScraperFailure =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ScraperFailure).title === 'string' &&
        typeof (item as ScraperFailure).error === 'string',
    );
  } catch {
    return [];
  }
}

function rowToEntry(row: ScraperLogRow): ScraperLogEntry {
  return {
    id: row.id,
    sourceId: row.source_id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    fetched: row.fetched,
    inserted: row.inserted,
    duplicates: row.duplicates,
    failures: parseFailures(row.failures),
    notModified: row.not_modified === 1,
    error: row.error,
  };
}

/** Persists one finished scraper run; returns the log row id. */
export function recordScraperRun(db: Database.Database, summary: ScraperRunSummary): number {
  const result = db
    .prepare(
      `INSERT INTO scraper_logs
         (source_id, started_at, finished_at, fetched, inserted, duplicates, failures, not_modified, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      summary.sourceId,
      summary.startedAt,
      summary.finishedAt,
      summary.fetched,
      summary.inserted,
      summary.duplicates,
      JSON.stringify(summary.failures),
      summary.notModified ? 1 : 0,
      summary.error,
    );
  return Number(result.lastInsertRowid);
}

/** Most recent run for one source, or null if it has never run. */
export function getLatestRunBySource(
  db: Database.Database,
  sourceId: string,
): ScraperLogEntry | null {
  const row = db
    .prepare(
      `SELECT * FROM scraper_logs WHERE source_id = ?
       ORDER BY started_at DESC, id DESC LIMIT 1`,
    )
    .get(sourceId) as ScraperLogRow | undefined;
  return row ? rowToEntry(row) : null;
}

/** Most recent finished_at across all runs (scheduler due calculation), or null. */
export function getLatestFinishedAt(db: Database.Database): string | null {
  const row = db.prepare('SELECT MAX(finished_at) AS latest FROM scraper_logs').get() as {
    latest: string | null;
  };
  return row.latest;
}

export function listRecentScraperRuns(db: Database.Database, limit = 20): ScraperLogEntry[] {
  const safeLimit = limit > 0 ? Math.floor(limit) : 20;
  const rows = db
    .prepare('SELECT * FROM scraper_logs ORDER BY started_at DESC, id DESC LIMIT ?')
    .all(safeLimit) as ScraperLogRow[];
  return rows.map(rowToEntry);
}
