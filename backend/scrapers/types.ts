import type Database from 'better-sqlite3';
import type { ScraperRunSummary } from '../../shared/scraper';

export interface ScraperContext {
  /** Clock for timestamps; injectable for deterministic tests. */
  now?: () => string;
}

/**
 * A allowlisted source. Implementations must: check robots before
 * fetching, use PoliteHttpClient, never throw (report via summary.error),
 * and only produce raw items for the normalizer/loader pipeline.
 * Adding a scraper must not require UI or DB changes.
 */
export interface Scraper {
  id: string;
  name: string;
  run(db: Database.Database, context?: ScraperContext): Promise<ScraperRunSummary>;
}

export type { ScraperRunSummary };
