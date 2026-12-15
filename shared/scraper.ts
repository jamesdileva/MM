/** Serializable scraper run summary shared by backend, IPC, and renderer. */

export interface ScraperFailure {
  title: string;
  error: string;
}

export interface ScraperRunSummary {
  sourceId: string;
  startedAt: string;
  finishedAt: string;
  fetched: number;
  inserted: number;
  duplicates: number;
  failures: ScraperFailure[];
  notModified: boolean;
  error: string | null;
}
