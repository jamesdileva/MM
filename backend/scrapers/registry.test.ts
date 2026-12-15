import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from '../database';
import { recordScraperRun } from '../scraperLogs';
import { isSourceEnabled, setSourceEnabled } from '../settings';
import { PoliteHttpClient } from './http';
import { parseRobotsTxt } from './robots';
import {
  SCRAPER_DEFINITIONS,
  createScrapers,
  filterEnabledScrapers,
  listScraperStatuses,
} from './registry';

describe('scraper registry', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-registry-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const deps = {
    http: new PoliteHttpClient({
      fetchFn: async () => ({ status: 200, headers: { get: () => null }, text: async () => '{}' }),
    }),
    getRobotPolicy: async () => parseRobotsTxt('User-agent: *\n'),
  };

  it('defines wave-1 + wave-2 sources (10 definitions)', () => {
    const expectedIds = [
      'federal-register',
      'usa-gov',
      'irs-credits',
      'energy-gov',
      'energystar',
      'federal-register-treasury',
      'cfpb-newsroom',
      'irs-newsroom',
      'steam-specials',
      'class-actions',
      'fed-news',
      'bls-news',
      'coindesk-news',
    ];
    expect(SCRAPER_DEFINITIONS.map((d) => d.id)).toEqual(expectedIds);
    const def = SCRAPER_DEFINITIONS[0];
    expect(def.homepageUrl).toBe('https://www.federalregister.gov');
    expect(createScrapers(deps).map((s) => s.id)).toEqual(expectedIds);
  });

  it('sources are enabled by default and respect the persisted toggle', () => {
    const scrapers = createScrapers(deps);
    expect(isSourceEnabled(db, 'federal-register')).toBe(true);
    expect(filterEnabledScrapers(db, scrapers)).toHaveLength(scrapers.length);

    setSourceEnabled(db, 'federal-register', false);
    expect(isSourceEnabled(db, 'federal-register')).toBe(false);
    const enabled = filterEnabledScrapers(db, scrapers);
    expect(enabled.map((s) => s.id)).not.toContain('federal-register');
    expect(enabled).toHaveLength(scrapers.length - 1);
  });

  it('reports last-run status per source from scraper_logs', () => {
    recordScraperRun(db, {
      sourceId: 'federal-register',
      startedAt: '2026-12-14T10:00:00.000Z',
      finishedAt: '2026-12-14T10:00:05.000Z',
      fetched: 20,
      inserted: 5,
      duplicates: 15,
      failures: [],
      notModified: false,
      error: null,
    });
    const statuses = listScraperStatuses(db);
    const federal = statuses.find((s) => s.id === 'federal-register');
    expect(federal).toMatchObject({
      enabled: true,
      lastRunAt: '2026-12-14T10:00:00.000Z',
      lastInserted: 5,
      lastError: null,
    });
    const usa = statuses.find((s) => s.id === 'usa-gov');
    expect(usa?.lastRunAt).toBeNull();
    expect(usa?.lastInserted).toBeNull();
  });
});
