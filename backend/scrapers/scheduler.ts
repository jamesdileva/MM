import type Database from 'better-sqlite3';
import type { ScraperRunSummary } from '../../shared/scraper';
import type { ScraperFrequency } from '../../shared/settings';
import { getLatestFinishedAt } from '../scraperLogs';
import type { Scraper } from './types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function getFrequencyIntervalMs(frequency: ScraperFrequency): number | null {
  switch (frequency) {
    case 'hourly':
      return HOUR_MS;
    case 'daily':
      return DAY_MS;
    case 'manual':
      return null;
  }
}

export function isRefreshDue(
  frequency: ScraperFrequency,
  lastFinishedAt: string | null,
  nowMs: number,
): boolean {
  const interval = getFrequencyIntervalMs(frequency);
  if (interval === null) {
    return false;
  }
  if (lastFinishedAt === null) {
    return true;
  }
  const last = Date.parse(lastFinishedAt);
  return !Number.isFinite(last) || nowMs - last >= interval;
}

/** Delay until the next due run, or null when scheduling is off (manual). */
export function computeNextRunDelayMs(
  frequency: ScraperFrequency,
  lastFinishedAt: string | null,
  nowMs: number,
): number | null {
  const interval = getFrequencyIntervalMs(frequency);
  if (interval === null) {
    return null;
  }
  if (isRefreshDue(frequency, lastFinishedAt, nowMs)) {
    return 0;
  }
  const last = Date.parse(lastFinishedAt as string);
  return Math.max(0, last + interval - nowMs);
}

export interface RefreshSchedulerDeps {
  db: Database.Database;
  getScrapers: () => Scraper[];
  getFrequency: () => ScraperFrequency;
  execute: (db: Database.Database, scrapers: Scraper[]) => Promise<ScraperRunSummary[]>;
  now?: () => number;
  setTimer?: (fn: () => void, delayMs: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  onError?: (err: unknown) => void;
}

/**
 * Main-process refresh scheduler: due = frequency interval elapsed since
 * the last logged run (any source). Manual mode schedules nothing.
 * Manual and scheduled runs share one guarded execution path — a second
 * trigger while running joins the in-flight run instead of overlapping.
 */
export class RefreshScheduler {
  private readonly deps: RefreshSchedulerDeps;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, delayMs: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private timer: unknown = null;
  private currentRun: Promise<ScraperRunSummary[]> | null = null;
  private stopped = true;

  constructor(deps: RefreshSchedulerDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => Date.now());
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer =
      deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  start(): void {
    this.stopped = false;
    this.scheduleNext();
  }

  stop(): void {
    this.stopped = true;
    this.clearPending();
  }

  /** Recomputes the pending timer (e.g. after a frequency change). */
  reschedule(): void {
    if (this.stopped) {
      return;
    }
    this.clearPending();
    this.scheduleNext();
  }

  get isRunning(): boolean {
    return this.currentRun !== null;
  }

  /** Next scheduled run instant (ISO), or null in manual mode / while running. */
  nextRunAt(): string | null {
    if (this.currentRun) {
      return null;
    }
    const frequency = this.deps.getFrequency();
    const interval = getFrequencyIntervalMs(frequency);
    if (interval === null) {
      return null;
    }
    const nowMs = this.now();
    const last = getLatestFinishedAt(this.deps.db);
    if (last === null || isRefreshDue(frequency, last, nowMs)) {
      return new Date(nowMs).toISOString();
    }
    return new Date(Date.parse(last) + interval).toISOString();
  }

  runNow(): Promise<ScraperRunSummary[]> {
    if (this.currentRun) {
      return this.currentRun;
    }
    const run = (async (): Promise<ScraperRunSummary[]> => {
      try {
        return await this.deps.execute(this.deps.db, this.deps.getScrapers());
      } finally {
        this.currentRun = null;
        this.scheduleNext();
      }
    })();
    this.currentRun = run;
    return run;
  }

  private clearPending(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (this.stopped || this.currentRun) {
      return;
    }
    const delay = computeNextRunDelayMs(
      this.deps.getFrequency(),
      getLatestFinishedAt(this.deps.db),
      this.now(),
    );
    if (delay === null) {
      return;
    }
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.runNow().catch((err: unknown) => {
        this.deps.onError?.(err);
      });
    }, delay);
  }
}
