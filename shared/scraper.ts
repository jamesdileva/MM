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

export interface ScraperSourceStatus {
  id: string;
  name: string;
  homepageUrl: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastInserted: number | null;
  lastError: string | null;
}

export interface SchedulerStatus {
  frequency: string;
  running: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
}
