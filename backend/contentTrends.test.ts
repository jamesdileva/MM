import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createContentCandidate,
  generateContentCandidates,
  getTrendClusters,
  getTrendsSummary,
} from './contentTrends';
import { initializeDatabase } from './database';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import { insertOpportunity, listAllOpportunities } from './opportunities';
import { countOpportunities } from './opportunities';

const NOW = '2026-12-14T12:00:00.000Z';

function insertAt(
  db: Database.Database,
  raw: RawOpportunityInput,
  createdAt: string,
): void {
  const result = insertOpportunity(
    db,
    normalizeOpportunity(raw, { now: () => createdAt }),
  );
  if (result.outcome !== 'inserted') {
    throw new Error('expected insert');
  }
}

describe('trend clustering + candidates', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-trends-'));
    db = initializeDatabase(join(dir, 'test.db'));
    insertAt(db, { title: 'Heat pump rebates explained', category: 'Government', source: 'energy-gov', tags: ['rebates'] }, '2026-12-13T00:00:00.000Z');
    insertAt(db, { title: 'Rebates for insulation upgrades', category: 'Government', source: 'energy-gov', tags: ['rebates'] }, '2026-12-12T00:00:00.000Z');
    insertAt(db, { title: 'State rebate roundup', category: 'Government', source: 'manual', tags: ['rebates'] }, '2026-12-11T00:00:00.000Z');
    insertAt(db, { title: 'Old rebate archive note', category: 'Government', source: 'manual', tags: ['rebates'] }, '2026-12-01T00:00:00.000Z');
    insertAt(db, { title: 'Unrelated survey panel', category: 'Survey', source: 'manual' }, '2026-12-13T00:00:00.000Z');
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('clusters by token/tag with 7d velocity', () => {
    const clusters = getTrendClusters(db, { now: NOW });
    const rebates = clusters.find((c) => c.key === 'rebates');
    expect(rebates).toMatchObject({ itemCount: 4, last7Days: 3, prior7Days: 1, delta: 2 });
    expect(rebates?.kind).toBe('tag');
  });

  it('generates candidates only for clusters not already covered by Content', () => {
    const before = generateContentCandidates(db, getTrendClusters(db, { now: NOW }));
    expect(before.some((c) => c.key === 'rebates')).toBe(true);

    insertAt(
      db,
      { title: 'Rebates: weekly roundup draft', category: 'Content', source: 'seed', tags: ['rebates'] },
      '2026-12-13T00:00:00.000Z',
    );
    const after = generateContentCandidates(db, getTrendClusters(db, { now: NOW }));
    expect(after.some((c) => c.key === 'rebates')).toBe(false);
  });

  it('createContentCandidate persists a Content topic once (loader dedup)', () => {
    const candidate = generateContentCandidates(db, getTrendClusters(db, { now: NOW })).find(
      (c) => c.key === 'rebates',
    );
    expect(candidate).toBeTruthy();
    const summary = createContentCandidate(
      db,
      candidate as { title: string; description: string; tags: string[] },
      { now: () => NOW },
    );
    expect(summary.inserted).toBe(1);
    const content = listAllOpportunities(db).filter((o) => o.category === 'Content');
    expect(content).toHaveLength(1);
    expect(content[0].source).toBe('content-trends');

    const again = createContentCandidate(
      db,
      candidate as { title: string; description: string; tags: string[] },
      { now: () => NOW },
    );
    expect(again.inserted).toBe(0);
    expect(countOpportunities(db)).toBe(6);
  });

  it('empty DB yields empty trends', () => {
    const empty = initializeDatabase(join(dir, 'empty.db'));
    try {
      expect(getTrendsSummary(empty, { now: NOW })).toEqual({ clusters: [], candidates: [] });
    } finally {
      empty.close();
    }
  });
});
