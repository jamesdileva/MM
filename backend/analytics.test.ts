import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAnalytics } from './analytics';
import { initializeDatabase } from './database';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import {
  insertOpportunity,
  listStatusHistory,
  updateOpportunityStatus,
} from './opportunities';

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

describe('status_history + analytics', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-analytics-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('records initial and transition history (same-status is not a transition)', () => {
    const id = insertAt(db, { title: 'Hist offer', source: 'seed' }, '2026-12-01T00:00:00.000Z');
    updateOpportunityStatus(db, id, 'open', '2026-12-02T00:00:00.000Z');
    updateOpportunityStatus(db, id, 'completed', '2026-12-11T00:00:00.000Z');

    const history = listStatusHistory(db, id);
    expect(history.map((h) => [h.fromStatus, h.toStatus])).toEqual([
      [null, 'open'],
      ['open', 'completed'],
    ]);
  });

  it('computes totals, categories, freshness windows, and time-to-complete', () => {
    const quickDone = insertAt(
      db,
      {
        title: 'Quick done',
        category: 'Cashback',
        reward: 100,
        estimatedMinutes: 20,
        difficulty: 2,
        risk: 1,
        source: 'seed',
      },
      '2026-12-01T00:00:00.000Z',
    );
    updateOpportunityStatus(db, quickDone, 'completed', '2026-12-11T00:00:00.000Z'); // 10 days

    const slowDone = insertAt(
      db,
      {
        title: 'Slow done',
        category: 'Cashback',
        reward: 50,
        estimatedMinutes: 10,
        difficulty: 1,
        risk: 1,
        source: 'seed',
      },
      '2026-12-01T00:00:00.000Z',
    );
    updateOpportunityStatus(db, slowDone, 'completed', '2026-12-06T00:00:00.000Z'); // 5 days

    insertAt(
      db,
      {
        title: 'Fresh open',
        category: 'Survey',
        reward: 10,
        estimatedMinutes: 0,
        difficulty: 0,
        expiration: '2026-12-20',
        source: 'manual',
      },
      '2026-12-13T00:00:00.000Z',
    );

    const analytics = getAnalytics(db, { now: NOW });
    expect(analytics.total).toBe(3);
    expect(analytics.completed).toBe(2);
    expect(analytics.open).toBe(1);
    expect(analytics.completionRate).toBeCloseTo(2 / 3);
    expect(analytics.avgTimeToCompleteDays).toBeCloseTo(7.5);
    expect(analytics.addedLast7Days).toBe(1);
    expect(analytics.addedPrior7Days).toBe(2); // both Dec 1 items fall in the prior window
    expect(analytics.addedByWeek).toHaveLength(8);
    // Dec 13 (Sun) sits in the week before Monday Dec 14; current week is empty.
    expect(analytics.addedByWeek[6].count).toBe(1);
    expect(analytics.addedByWeek[7].count).toBe(0);

    const cashback = analytics.byCategory.find((c) => c.category === 'Cashback');
    expect(cashback).toMatchObject({ total: 2, completed: 2 });
    expect(cashback?.completionRate).toBe(1);
    expect(cashback?.avgScore).not.toBeNull();

    expect(analytics.expiringSoon).toHaveLength(1);
    expect(analytics.expiringSoon[0].title).toBe('Fresh open');
    expect(analytics.expiringSoon[0].daysUntil).toBe(6);
  });

  it('returns an empty summary for a fresh DB (weeks still present)', () => {
    const analytics = getAnalytics(db, { now: NOW });
    expect(analytics.total).toBe(0);
    expect(analytics.completionRate).toBe(0);
    expect(analytics.avgTimeToCompleteDays).toBeNull();
    expect(analytics.byCategory).toEqual([]);
    expect(analytics.addedByWeek).toHaveLength(8);
    expect(analytics.addedByWeek.every((w) => w.count === 0)).toBe(true);
  });
});
