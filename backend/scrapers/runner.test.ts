import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase, getSchemaVersion } from '../database';
import { listRecentScraperRuns } from '../scraperLogs';
import { runScrapers } from './runner';
import type { Scraper } from './types';

const NOW = '2026-12-14T12:00:00.000Z';

function fakeScraper(id: string, fail: boolean): Scraper {
  return {
    id,
    name: id,
    run: async () => {
      if (fail) {
        throw new Error('boom');
      }
      return {
        sourceId: id,
        startedAt: NOW,
        finishedAt: NOW,
        fetched: 2,
        inserted: 2,
        duplicates: 0,
        failures: [],
        notModified: false,
        error: null,
      };
    },
  };
}

describe('runScrapers + scraper_logs', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-runner-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('migrates to schema v10 with scraper_logs present', () => {
    expect(getSchemaVersion(db)).toBe(10);
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scraper_logs'")
      .get() as { name: string } | undefined;
    expect(table?.name).toBe('scraper_logs');
  });

  it('records successful and throwing scrapers without aborting the batch', async () => {
    const summaries = await runScrapers(
      db,
      [fakeScraper('ok-source', false), fakeScraper('bad-source', true)],
      { now: () => NOW },
    );
    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toMatchObject({ sourceId: 'ok-source', inserted: 2, error: null });
    expect(summaries[1]).toMatchObject({ sourceId: 'bad-source', error: 'boom' });

    const logs = listRecentScraperRuns(db);
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.sourceId).sort()).toEqual(['bad-source', 'ok-source']);
    expect(logs.find((l) => l.sourceId === 'bad-source')?.error).toBe('boom');
  });
});
