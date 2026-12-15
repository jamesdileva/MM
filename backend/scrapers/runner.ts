import type Database from 'better-sqlite3';
import type { ScraperRunSummary } from '../../shared/scraper';
import { recordScraperRun } from '../scraperLogs';
import type { Scraper, ScraperContext } from './types';

function errorSummary(scraper: Scraper, err: unknown, nowFn: () => string): ScraperRunSummary {
  const startedAt = nowFn();
  return {
    sourceId: scraper.id,
    startedAt,
    finishedAt: startedAt,
    fetched: 0,
    inserted: 0,
    duplicates: 0,
    failures: [],
    notModified: false,
    error: err instanceof Error ? err.message : String(err),
  };
}

/**
 * Runs allowlisted scrapers sequentially (manual-refresh semantics),
 * persists each run to scraper_logs, and never throws: per-source
 * failures surface in the returned summaries.
 */
export async function runScrapers(
  db: Database.Database,
  scrapers: Scraper[],
  context: ScraperContext = {},
): Promise<ScraperRunSummary[]> {
  const nowFn = context.now ?? (() => new Date().toISOString());
  const summaries: ScraperRunSummary[] = [];

  for (const scraper of scrapers) {
    let summary: ScraperRunSummary;
    try {
      summary = await scraper.run(db, context);
    } catch (err) {
      summary = errorSummary(scraper, err, nowFn);
    }
    try {
      recordScraperRun(db, summary);
    } catch (logErr) {
      console.error('[money-os] failed to record scraper run', logErr);
    }
    console.info(
      `[money-os] scraper ${summary.sourceId}: fetched=${summary.fetched} ` +
        `inserted=${summary.inserted} duplicates=${summary.duplicates} ` +
        `notModified=${summary.notModified}` +
        (summary.error ? ` error=${summary.error}` : ''),
    );
    summaries.push(summary);
  }

  return summaries;
}
