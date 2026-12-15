import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import {
  addIncomeEntry,
  deleteIncomeEntry,
  getIncomeSummary,
  listIncomeEntries,
  recordIncomeFromOpportunity,
} from './income';
import { normalizeOpportunity } from './normalize';
import { insertOpportunity } from './opportunities';

const NOW = '2026-12-14T12:00:00.000Z';

describe('income ledger', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-income-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('adds, lists newest-first, and deletes entries', () => {
    const first = addIncomeEntry(
      db,
      { amount: 100, label: 'Survey payout', category: 'Survey', occurredAt: '2026-12-01' },
      NOW,
    );
    addIncomeEntry(
      db,
      { amount: 250, label: 'Rebate received', currency: 'eur', occurredAt: '2026-12-10' },
      NOW,
    );
    expect(first.currency).toBe('USD');
    expect(listIncomeEntries(db).map((e) => e.label)).toEqual(['Rebate received', 'Survey payout']);
    expect(deleteIncomeEntry(db, first.id)).toBe(true);
    expect(listIncomeEntries(db)).toHaveLength(1);
  });

  it('summarizes this-month, categories, and last-6-month buckets', () => {
    addIncomeEntry(
      db,
      { amount: 100, label: 'A', category: 'Cashback', occurredAt: '2026-12-02' },
      NOW,
    );
    addIncomeEntry(
      db,
      { amount: 50, label: 'B', category: 'Cashback', occurredAt: '2026-12-13' },
      NOW,
    );
    addIncomeEntry(
      db,
      { amount: 70, label: 'C', category: 'Survey', occurredAt: '2026-10-05' },
      NOW,
    );

    const summary = getIncomeSummary(db, NOW);
    expect(summary.totalAllTime).toBe(220);
    expect(summary.totalThisMonth).toBe(150);
    expect(summary.entryCount).toBe(3);
    expect(summary.byCategory[0]).toEqual({ category: 'Cashback', total: 150, count: 2 });
    expect(summary.byMonth).toHaveLength(6);
    expect(summary.byMonth[5]).toEqual({ month: '2026-12', total: 150, count: 2 });
    expect(summary.byMonth[3]).toEqual({ month: '2026-10', total: 70, count: 1 });
  });

  it('records income from a completed opportunity and rejects zero rewards', () => {
    const inserted = insertOpportunity(
      db,
      normalizeOpportunity(
        { title: 'Paid survey', category: 'Survey', reward: 25, source: 'seed' },
        { now: () => NOW },
      ),
    );
    if (inserted.outcome !== 'inserted') {
      throw new Error('expected insert');
    }
    const entry = recordIncomeFromOpportunity(db, inserted.id, {}, NOW);
    expect(entry).toMatchObject({ amount: 25, category: 'Survey', opportunityId: inserted.id });

    const freebie = insertOpportunity(
      db,
      normalizeOpportunity(
        { title: 'Free guide', category: 'Government', reward: 0, source: 'seed' },
        { now: () => NOW },
      ),
    );
    if (freebie.outcome !== 'inserted') {
      throw new Error('expected insert');
    }
    expect(() => recordIncomeFromOpportunity(db, freebie.id, {}, NOW)).toThrow(RangeError);
    expect(() => recordIncomeFromOpportunity(db, 'missing', {}, NOW)).toThrow(/not found/);
  });

  it('validates amounts, labels, currencies, and dates', () => {
    expect(() => addIncomeEntry(db, { amount: 0, label: 'X' }, NOW)).toThrow(RangeError);
    expect(() => addIncomeEntry(db, { amount: 5, label: ' ' }, NOW)).toThrow(/label is required/);
    expect(() => addIncomeEntry(db, { amount: 5, label: 'X', currency: 'US' }, NOW)).toThrow(
      /Invalid currency/,
    );
    expect(() =>
      addIncomeEntry(db, { amount: 5, label: 'X', occurredAt: 'yesterday' }, NOW),
    ).toThrow(/Invalid occurredAt/);
  });
});
