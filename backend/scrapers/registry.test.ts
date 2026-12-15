import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from '../database';
import { isSourceEnabled, setSourceEnabled } from '../settings';
import { PoliteHttpClient } from './http';
import { parseRobotsTxt } from './robots';
import { SCRAPER_DEFINITIONS, createScrapers, filterEnabledScrapers } from './registry';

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

  it('defines all wave-1 sources with homepages', () => {
    expect(SCRAPER_DEFINITIONS.map((d) => d.id)).toEqual([
      'federal-register',
      'usa-gov',
      'irs-credits',
      'energy-gov',
      'energystar',
    ]);
    const def = SCRAPER_DEFINITIONS[0];
    expect(def.homepageUrl).toBe('https://www.federalregister.gov');
    expect(createScrapers(deps).map((s) => s.id)).toEqual([
      'federal-register',
      'usa-gov',
      'irs-credits',
      'energy-gov',
      'energystar',
    ]);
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
});
