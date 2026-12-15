import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { countOpportunities } from './opportunities';
import { loadOpportunitiesFromJson, loadSeedOpportunities, SEED_OPPORTUNITIES } from './seed';

const FIXED_NOW = '2026-12-14T00:00:00.000Z';

describe('seed loading', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-seed-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('loads every seed item on first run', () => {
    const summary = loadSeedOpportunities(db, { now: () => FIXED_NOW });
    expect(summary.inserted).toBe(SEED_OPPORTUNITIES.length);
    expect(summary.duplicates).toBe(0);
    expect(summary.failures).toEqual([]);
    expect(countOpportunities(db)).toBe(SEED_OPPORTUNITIES.length);
  });

  it('is idempotent: reloads insert nothing new', () => {
    loadSeedOpportunities(db, { now: () => FIXED_NOW });
    const second = loadSeedOpportunities(db, { now: () => FIXED_NOW });
    expect(second.inserted).toBe(0);
    expect(second.duplicates).toBe(SEED_OPPORTUNITIES.length);
    expect(countOpportunities(db)).toBe(SEED_OPPORTUNITIES.length);
  });

  it('loads manual JSON and collects per-item failures without aborting', () => {
    const json = JSON.stringify([
      { title: 'Manual offer', reward: 10, url: 'https://example.com/manual' },
      { reward: 5 },
      { title: 'Another manual offer', reward: '$20' },
    ]);
    const summary = loadOpportunitiesFromJson(db, json, {
      source: 'manual',
      now: () => FIXED_NOW,
    });
    expect(summary.inserted).toBe(2);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0].error).toMatch(/title is required/);
    expect(countOpportunities(db)).toBe(2);
  });

  it('flags fuzzy same-source titles as possible duplicates without dropping them', () => {
    const summary = loadOpportunitiesFromJson(
      db,
      JSON.stringify([
        {
          title: 'Automatic Enrollment Requirements Under Section 414A',
          url: 'https://www.federalregister.gov/documents/2026/01/01/2026-1/a',
        },
        {
          title: 'Automatic Enrollment Requirements Under Section 414A',
          url: 'https://www.federalregister.gov/documents/2026/06/01/2026-2/a',
        },
        { title: 'Completely unrelated banking offer today', url: 'https://example.com/other' },
      ]),
      { source: 'federal-register', now: () => FIXED_NOW },
    );
    expect(summary.inserted).toBe(3);
    expect(summary.possibleDuplicates).toHaveLength(1);
    expect(summary.possibleDuplicates[0].similarTo).toContain('Automatic Enrollment');
    expect(summary.possibleDuplicates[0].similarity).toBe(1);
    expect(countOpportunities(db)).toBe(3);
  });

  it('rejects non-array JSON payloads', () => {
    expect(() => loadOpportunitiesFromJson(db, '{"title":"x"}')).toThrow(/must be an array/);
    expect(() => loadOpportunitiesFromJson(db, 'not json')).toThrow();
  });
});
