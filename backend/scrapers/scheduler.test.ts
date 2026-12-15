import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase } from '../database';
import { recordScraperRun } from '../scraperLogs';
import type { ScraperRunSummary } from '../../shared/scraper';
import type { ScraperFrequency } from '../../shared/settings';
import type { Scraper } from './types';
import {
  RefreshScheduler,
  computeNextRunDelayMs,
  getFrequencyIntervalMs,
  isRefreshDue,
} from './scheduler';

const NOW_MS = Date.parse('2026-12-14T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;

describe('scheduler due calculation (pure)', () => {
  it('maps frequencies to intervals (manual = off)', () => {
    expect(getFrequencyIntervalMs('manual')).toBeNull();
    expect(getFrequencyIntervalMs('hourly')).toBe(HOUR);
    expect(getFrequencyIntervalMs('daily')).toBe(24 * HOUR);
  });

  it('manual is never due and never schedules', () => {
    expect(isRefreshDue('manual', null, NOW_MS)).toBe(false);
    expect(computeNextRunDelayMs('manual', null, NOW_MS)).toBeNull();
  });

  it('no last run means due immediately for hourly/daily', () => {
    expect(isRefreshDue('hourly', null, NOW_MS)).toBe(true);
    expect(computeNextRunDelayMs('daily', null, NOW_MS)).toBe(0);
  });

  it('hourly becomes due 61 minutes after the last run, not at 59', () => {
    const last = new Date(NOW_MS - 61 * 60 * 1000).toISOString();
    expect(isRefreshDue('hourly', last, NOW_MS)).toBe(true);
    const recent = new Date(NOW_MS - 59 * 60 * 1000).toISOString();
    expect(isRefreshDue('hourly', recent, NOW_MS)).toBe(false);
    expect(computeNextRunDelayMs('hourly', recent, NOW_MS)).toBe(60 * 1000);
  });
});

interface FakeTimer {
  fn: () => void;
  delay: number;
}

describe('RefreshScheduler', () => {
  let dir: string;
  let db: Database.Database;
  let pending: FakeTimer | null;
  let frequency: ScraperFrequency;
  let execute: (db: Database.Database, scrapers: Scraper[]) => Promise<ScraperRunSummary[]>;

  function makeScheduler() {
    return new RefreshScheduler({
      db,
      getScrapers: () => [],
      getFrequency: () => frequency,
      execute,
      now: () => NOW_MS,
      setTimer: (fn, delay) => {
        pending = { fn, delay };
        return pending;
      },
      clearTimer: (handle) => {
        if (pending === handle) {
          pending = null;
        }
      },
    });
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-sched-'));
    db = initializeDatabase(join(dir, 'test.db'));
    pending = null;
    frequency = 'manual';
    execute = vi.fn(async () => []);
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('schedules nothing in manual mode', () => {
    const scheduler = makeScheduler();
    scheduler.start();
    expect(pending).toBeNull();
    scheduler.stop();
  });

  it('schedules an immediate run when hourly and never run', async () => {
    frequency = 'hourly';
    const scheduler = makeScheduler();
    scheduler.start();
    expect(pending?.delay).toBe(0);

    pending?.fn();
    await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    scheduler.stop();
  });

  it('joins an in-flight run instead of overlapping (runNow guard)', async () => {
    let release: (value: never[]) => void = () => undefined;
    execute = vi.fn(
      () =>
        new Promise<never[]>((resolve) => {
          release = resolve;
        }),
    );
    const scheduler = makeScheduler();
    const first = scheduler.runNow();
    const second = scheduler.runNow();
    expect(second).toBe(first);
    expect(scheduler.isRunning).toBe(true);

    release([]);
    await first;
    expect(execute).toHaveBeenCalledTimes(1);
    expect(scheduler.isRunning).toBe(false);
  });

  it('nextRunAt reflects manual mode, due-now, and last+interval', () => {
    const scheduler = makeScheduler();
    expect(scheduler.nextRunAt()).toBeNull();

    frequency = 'hourly';
    expect(scheduler.nextRunAt()).toBe(new Date(NOW_MS).toISOString());

    recordScraperRun(db, {
      sourceId: 'federal-register',
      startedAt: new Date(NOW_MS - 30 * 60 * 1000).toISOString(),
      finishedAt: new Date(NOW_MS - 30 * 60 * 1000).toISOString(),
      fetched: 1,
      inserted: 1,
      duplicates: 0,
      failures: [],
      notModified: false,
      error: null,
    });
    expect(scheduler.nextRunAt()).toBe(new Date(NOW_MS + 30 * 60 * 1000).toISOString());
  });

  it('reschedule picks up a frequency change', async () => {
    const scheduler = makeScheduler();
    scheduler.start();
    expect(pending).toBeNull();

    frequency = 'daily';
    scheduler.reschedule();
    expect(pending?.delay).toBe(0);

    scheduler.stop();
    expect(pending).toBeNull();
  });
});
