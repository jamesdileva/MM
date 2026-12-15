import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { rescoreAll, searchOpportunities, setOpportunityStatus } from './engine';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import { getOpportunityById, insertOpportunity } from './opportunities';

const NOW = '2026-12-14T12:00:00.000Z';

function insert(db: Database.Database, raw: RawOpportunityInput): string {
  const result = insertOpportunity(db, normalizeOpportunity(raw, { now: () => NOW }));
  if (result.outcome !== 'inserted') {
    throw new Error(`expected insert, got duplicate of ${result.existingId}`);
  }
  return result.id;
}

describe('Opportunity Engine', () => {
  let dir: string;
  let dbPath: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-engine-'));
    dbPath = join(dir, 'test.db');
    db = initializeDatabase(dbPath);
    insert(db, {
      title: 'Quick card cashback',
      description: 'Everyday card bonus',
      category: 'Cashback',
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      risk: 1,
      country: 'US',
      expiration: '2026-12-20',
      source: 'seed',
      tags: ['card'],
    });
    insert(db, {
      title: 'Slow bank bonus',
      description: 'Big deposit bonus',
      category: 'Signup Bonus',
      reward: 300,
      estimatedMinutes: 120,
      difficulty: 3,
      risk: 2,
      country: 'US',
      expiration: '2027-06-01',
      source: 'seed',
      tags: ['bank'],
    });
    insert(db, {
      title: 'Mystery survey',
      description: 'Unknown effort survey',
      category: 'Survey',
      reward: 10,
      source: 'manual',
    });
    insert(db, {
      title: 'Expired card deal',
      description: 'Cashback that already ended',
      category: 'Cashback',
      reward: 50,
      estimatedMinutes: 10,
      difficulty: 1,
      risk: 1,
      country: 'CA',
      expiration: '2026-01-01',
      source: 'seed',
      tags: ['card'],
    });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('sorts by computed score descending with unscored last', () => {
    const results = searchOpportunities(db, { now: NOW });
    expect(results.map((o) => o.title)).toEqual([
      'Expired card deal', // 50 / (10×1) = 5
      'Quick card cashback', // 100 / (20×2) = 2.5
      'Slow bank bonus', // 300 / (120×3) ≈ 0.83
      'Mystery survey', // unscored (0 time/difficulty)
    ]);
    expect(results[3].score).toBeNull();
  });

  it('applies combined filters (category + reward + time + keyword)', () => {
    const results = searchOpportunities(db, {
      category: 'cashback',
      minReward: 80,
      maxMinutes: 30,
      keyword: 'card',
      now: NOW,
    });
    expect(results.map((o) => o.title)).toEqual(['Quick card cashback']);
  });

  it('excludes unspecified (0) minutes/difficulty/risk when a bound is set', () => {
    const byTime = searchOpportunities(db, { maxMinutes: 1000, now: NOW });
    expect(byTime.map((o) => o.title)).not.toContain('Mystery survey');
    const byDifficulty = searchOpportunities(db, { maxDifficulty: 5, now: NOW });
    expect(byDifficulty.map((o) => o.title)).not.toContain('Mystery survey');
    const byRisk = searchOpportunities(db, { maxRisk: 5, now: NOW });
    expect(byRisk.map((o) => o.title)).not.toContain('Mystery survey');
  });

  it('filters by country/source/status case-insensitively where applicable', () => {
    expect(searchOpportunities(db, { country: 'ca', now: NOW }).map((o) => o.title)).toEqual([
      'Expired card deal',
    ]);
    expect(searchOpportunities(db, { source: 'MANUAL', now: NOW }).map((o) => o.title)).toEqual([
      'Mystery survey',
    ]);
    expect(searchOpportunities(db, { status: 'completed', now: NOW })).toEqual([]);
  });

  it('supports minScore and expiry windows against the injected clock', () => {
    expect(searchOpportunities(db, { minScore: 2, now: NOW }).map((o) => o.title)).toEqual([
      'Expired card deal',
      'Quick card cashback',
    ]);
    expect(
      searchOpportunities(db, { expiringWithinDays: 30, now: NOW }).map((o) => o.title),
    ).toEqual(['Quick card cashback']);
    expect(
      searchOpportunities(db, { expiresBefore: '2026-12-31', now: NOW }).map((o) => o.title),
    ).toEqual(['Expired card deal', 'Quick card cashback']);
  });

  it('persists status transitions (verified after reopening the DB file)', () => {
    const [first] = searchOpportunities(db, { now: NOW });
    const updated = setOpportunityStatus(db, first.id, 'completed', { now: () => NOW });
    expect(updated?.status).toBe('completed');
    expect(updated?.updatedAt).toBe(NOW);

    db.close();
    const reopened = initializeDatabase(dbPath);
    try {
      expect(getOpportunityById(reopened, first.id)?.status).toBe('completed');
      expect(
        searchOpportunities(reopened, { status: 'completed', now: NOW }).map((o) => o.title),
      ).toEqual([first.title]);
    } finally {
      reopened.close();
    }
    db = initializeDatabase(dbPath); // afterEach closes `db`
  });

  it('returns undefined when setting status on an unknown id', () => {
    expect(setOpportunityStatus(db, 'no-such-id', 'ignored')).toBeUndefined();
  });

  it('preferredCountry breaks score ties without filtering anything out', () => {
    insert(db, {
      title: 'Tie US item',
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      risk: 1,
      country: 'US',
      source: 'seed',
    });
    insert(db, {
      title: 'Tie CA item',
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      risk: 1,
      country: 'CA',
      source: 'seed',
    });
    const preferred = searchOpportunities(db, {
      keyword: 'Tie',
      preferredCountry: 'CA',
      now: NOW,
    });
    expect(preferred.map((o) => o.title)).toEqual(['Tie CA item', 'Tie US item']);
    expect(preferred[0].score).toBeCloseTo(preferred[1].score as number);
  });

  it('rescoreAll persists snapshots once, then reports no changes', () => {
    const summary = rescoreAll(db, { now: () => NOW });
    expect(summary).toEqual({ scored: 3, unscored: 1, updated: 3 });

    const quick = searchOpportunities(db, { category: 'Cashback', minReward: 80, now: NOW })[0];
    // v2: (100 × 0.9 cashback prior) / (20 × 2 × 1) = 2.25
    expect(getOpportunityById(db, quick.id)?.score).toBeCloseTo(2.25);

    const second = rescoreAll(db, { now: () => NOW });
    expect(second).toEqual({ scored: 3, unscored: 1, updated: 0 });
  });
});
