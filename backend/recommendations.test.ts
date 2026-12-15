import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import { insertOpportunity } from './opportunities';
import {
  adjustContentScore,
  dismissPossibleDuplicate,
  findPossibleDuplicates,
  getCategoryTrends,
  getRecommendations,
} from './recommendations';
import { setSettings } from './settings';

const NOW = '2026-12-14T12:00:00.000Z';

function insertAt(
  db: Database.Database,
  raw: RawOpportunityInput,
  createdAt: string,
): string {
  const result = insertOpportunity(
    db,
    normalizeOpportunity(raw, { now: () => createdAt }),
  );
  if (result.outcome !== 'inserted') {
    throw new Error('expected insert');
  }
  return result.id;
}

describe('recommendations + trends + duplicate review', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-recs-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('builds explainable recommendations across rules without duplicating items', () => {
    insertAt(
      db,
      {
        title: 'Completed cashback example',
        category: 'Cashback',
        reward: 10,
        estimatedMinutes: 5,
        difficulty: 1,
        risk: 1,
        status: 'completed',
        source: 'seed',
      },
      '2026-12-01T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Strong cashback',
        category: 'Cashback',
        reward: 100,
        estimatedMinutes: 20,
        difficulty: 2,
        risk: 1,
        country: 'CA',
        source: 'seed',
      },
      '2026-12-13T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Expiring deal',
        category: 'Coupon',
        reward: 20,
        estimatedMinutes: 60,
        difficulty: 3,
        risk: 2,
        country: 'US',
        expiration: '2026-12-16',
        source: 'seed',
      },
      '2026-12-13T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Quick survey win',
        category: 'Survey',
        reward: 30,
        estimatedMinutes: 5,
        difficulty: 1,
        risk: 1,
        source: 'seed',
      },
      '2026-12-02T00:00:00.000Z',
    );

    setSettings(db, { country: 'CA' });
    const recs = getRecommendations(db, { now: NOW, limit: 5 });

    const titles = recs.map((r) => r.opportunity.title);
    expect(new Set(titles).size).toBe(titles.length);
    const strong = recs.find((r) => r.opportunity.title === 'Strong cashback');
    expect(strong?.reasons.join(' ')).toContain('High score');
    expect(strong?.reasons.join(' ')).toContain('country preference (CA)');
    expect(strong?.reasons.join(' ')).toContain('completed 1 in Cashback');

    const expiring = recs.find((r) => r.opportunity.title === 'Expiring deal');
    expect(expiring?.reasons.join(' ')).toContain('Expires in 2d');
  });

  it('adjustContentScore boosts demand, discounts competition, leaves others unchanged', () => {
    const content = {
      id: 'c1',
      title: 'Rebates guide',
      description: '',
      category: 'Content',
      reward: 80,
      rewardType: 'cash',
      estimatedMinutes: 240,
      difficulty: 3,
      risk: 2,
      country: 'US',
      requirements: '',
      expiration: null,
      url: '',
      source: 'seed',
      tags: ['rebates'],
      probability: null,
      score: 2,
      status: 'open' as const,
      createdAt: '2026-12-13T00:00:00.000Z',
      updatedAt: '2026-12-13T00:00:00.000Z',
    };
    expect(adjustContentScore(content, { demandDelta: 3, similarCount: 1 })).toBeCloseTo(
      (2 * 1.3) / 1.15,
    );
    expect(adjustContentScore(content, { demandDelta: 0, similarCount: 0 })).toBe(2);
    expect(
      adjustContentScore({ ...content, category: 'Cashback' }, { demandDelta: 5, similarCount: 9 }),
    ).toBe(2);
    expect(
      adjustContentScore({ ...content, score: null }, { demandDelta: 5, similarCount: 0 }),
    ).toBeNull();
  });

  it('recommends a content idea with demand-adjusted reason', () => {
    insertAt(db, { title: 'Rebate roundup alpha', category: 'Government', source: 'energy-gov', tags: ['rebates'] }, '2026-12-13T00:00:00.000Z');
    insertAt(db, { title: 'Rebate roundup beta', category: 'Government', source: 'energy-gov', tags: ['rebates'] }, '2026-12-12T00:00:00.000Z');
    insertAt(db, { title: 'Rebate roundup gamma', category: 'Government', source: 'energy-gov', tags: ['rebates'] }, '2026-12-11T00:00:00.000Z');
    insertAt(
      db,
      {
        title: 'Rebates stacking guide',
        category: 'Content',
        reward: 80,
        estimatedMinutes: 240,
        difficulty: 3,
        risk: 2,
        source: 'seed',
        tags: ['rebates'],
      },
      '2026-12-13T00:00:00.000Z',
    );
    const recs = getRecommendations(db, { now: NOW, limit: 5 });
    const content = recs.find((r) => r.opportunity.title === 'Rebates stacking guide');
    expect(content?.reasons.join(' ')).toContain('Content idea');
    expect(content?.reasons.join(' ')).toContain('demand +');
  });

  it('trends compare last 7d vs prior 7d by category', () => {
    insertAt(db, { title: 'Recent A', category: 'Tax', source: 'seed' }, '2026-12-13T00:00:00.000Z');
    insertAt(db, { title: 'Recent B', category: 'Tax', source: 'seed' }, '2026-12-12T00:00:00.000Z');
    insertAt(db, { title: 'Older A', category: 'Tax', source: 'seed' }, '2026-12-01T00:00:00.000Z');

    const trends = getCategoryTrends(db, { now: NOW });
    const tax = trends.find((t) => t.category === 'Tax');
    expect(tax).toMatchObject({ last7Days: 2, prior7Days: 1, delta: 1 });
  });

  it('finds possible duplicates and hides dismissed pairs', () => {
    insertAt(
      db,
      {
        title: 'Automatic Enrollment Requirements Under Section 414A',
        url: 'https://www.federalregister.gov/documents/2026/01/01/2026-1/a',
        source: 'federal-register',
      },
      '2026-12-10T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Automatic Enrollment Requirements Under Section 414A',
        url: 'https://www.federalregister.gov/documents/2026/06/01/2026-2/a',
        source: 'federal-register',
      },
      '2026-12-11T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Automatic Enrollment Requirements Under Section 414A',
        url: 'https://example.com/other-source',
        source: 'manual',
      },
      '2026-12-11T00:00:00.000Z',
    );

    const pairs = findPossibleDuplicates(db);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].similarity).toBe(1);

    const remaining = dismissPossibleDuplicate(db, pairs[0].fingerprint);
    expect(remaining).toEqual([]);
    expect(findPossibleDuplicates(db)).toEqual([]);
  });

  it('returns empty results for a fresh DB', () => {
    expect(getRecommendations(db, { now: NOW })).toEqual([]);
    expect(getCategoryTrends(db, { now: NOW })).toEqual([]);
    expect(findPossibleDuplicates(db)).toEqual([]);
  });
});
