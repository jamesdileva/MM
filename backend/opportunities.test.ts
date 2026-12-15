import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import {
  countOpportunities,
  getOpportunityById,
  insertOpportunity,
  listOpportunities,
  setOpportunityProbability,
} from './opportunities';

const FIXED_NOW = '2026-12-14T00:00:00.000Z';

function normalized(raw: RawOpportunityInput) {
  return normalizeOpportunity(raw, { now: () => FIXED_NOW });
}

describe('opportunities repository', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-repo-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('inserts and round-trips an opportunity', () => {
    const result = insertOpportunity(
      db,
      normalized({
        title: '  Bank Bonus  ',
        description: 'Checking bonus',
        category: 'Signup Bonus',
        reward: 300,
        rewardType: 'cash',
        estimatedMinutes: 30,
        difficulty: 2,
        risk: 1,
        country: 'us',
        requirements: 'Direct deposit',
        url: 'https://Example.com/bonus/',
        source: 'Seed',
        tags: ['Bank', 'bank'],
      }),
    );
    expect(result.outcome).toBe('inserted');
    if (result.outcome !== 'inserted') {
      return;
    }
    const stored = getOpportunityById(db, result.id);
    expect(stored?.title).toBe('Bank Bonus');
    expect(stored?.country).toBe('US');
    expect(stored?.tags).toEqual(['bank']);
    expect(stored?.score).toBeNull();
    expect(stored?.createdAt).toBe(FIXED_NOW);
    expect(countOpportunities(db)).toBe(1);
  });

  it('treats the same normalized URL as a duplicate even with a different title', () => {
    const first = insertOpportunity(
      db,
      normalized({ title: 'Offer A', url: 'https://example.com/offer', source: 'seed' }),
    );
    const second = insertOpportunity(
      db,
      normalized({ title: 'Offer A renamed', url: 'https://EXAMPLE.com/offer/', source: 'other' }),
    );
    expect(first.outcome).toBe('inserted');
    expect(second.outcome).toBe('duplicate');
    expect(countOpportunities(db)).toBe(1);
  });

  it('treats tracking-param URL variants as the same canonical URL', () => {
    insertOpportunity(
      db,
      normalized({
        title: 'Tracked Offer',
        url: 'https://example.com/offer?utm_source=news&id=7',
        source: 'seed',
      }),
    );
    const variant = insertOpportunity(
      db,
      normalized({
        title: 'Tracked Offer (shared)',
        url: 'https://EXAMPLE.com/offer/?fbclid=abc&id=7',
        source: 'manual',
      }),
    );
    expect(variant.outcome).toBe('duplicate');
    expect(countOpportunities(db)).toBe(1);
  });

  it('allows the same source+title with a different URL (URL-primary dedup, migration v3)', () => {
    // Distinct documents legitimately share generic titles (live FR evidence, Sprint 3).
    insertOpportunity(
      db,
      normalized({ title: 'Same Offer', url: 'https://example.com/one', source: 'seed' }),
    );
    const distinct = insertOpportunity(
      db,
      normalized({ title: 'same   offer', url: 'https://example.com/two', source: 'SEED' }),
    );
    expect(distinct.outcome).toBe('inserted');
    expect(countOpportunities(db)).toBe(2);
  });

  it('treats same source+title as a duplicate when neither item has a URL', () => {
    insertOpportunity(db, normalized({ title: 'Same Offer', source: 'seed' }));
    const duplicate = insertOpportunity(db, normalized({ title: 'same   offer', source: 'SEED' }));
    expect(duplicate.outcome).toBe('duplicate');
    expect(countOpportunities(db)).toBe(1);
  });

  it('treats a URL-less repost of a titled item as a duplicate', () => {
    insertOpportunity(
      db,
      normalized({ title: 'Same Offer', url: 'https://example.com/one', source: 'seed' }),
    );
    const duplicate = insertOpportunity(db, normalized({ title: 'Same Offer', source: 'seed' }));
    expect(duplicate.outcome).toBe('duplicate');
    expect(countOpportunities(db)).toBe(1);
  });

  it('allows the same title from a different source', () => {
    insertOpportunity(
      db,
      normalized({ title: 'Same Offer', url: 'https://example.com/one', source: 'seed' }),
    );
    const other = insertOpportunity(
      db,
      normalized({ title: 'Same Offer', url: 'https://example.com/two', source: 'manual' }),
    );
    expect(other.outcome).toBe('inserted');
    expect(countOpportunities(db)).toBe(2);
  });

  it('round-trips probability and updates/clears it with validation', () => {
    const inserted = insertOpportunity(
      db,
      normalized({ title: 'Probable', probability: 0.5, source: 'seed' }),
    );
    expect(inserted.outcome).toBe('inserted');
    if (inserted.outcome !== 'inserted') {
      return;
    }
    expect(getOpportunityById(db, inserted.id)?.probability).toBe(0.5);

    const updated = setOpportunityProbability(db, inserted.id, 0.25, FIXED_NOW);
    expect(updated?.probability).toBe(0.25);
    expect(updated?.updatedAt).toBe(FIXED_NOW);

    const cleared = setOpportunityProbability(db, inserted.id, null);
    expect(cleared?.probability).toBeNull();

    expect(() => setOpportunityProbability(db, inserted.id, 1.5)).toThrow(RangeError);
    expect(() => setOpportunityProbability(db, inserted.id, 0)).toThrow(RangeError);
    expect(setOpportunityProbability(db, 'missing-id', 0.5)).toBeUndefined();
  });

  it('lists newest first and filters by status', () => {
    insertOpportunity(db, normalized({ title: 'First', source: 'seed' }));
    insertOpportunity(db, normalized({ title: 'Second', source: 'seed', status: 'completed' }));
    const all = listOpportunities(db);
    expect(all.map((o) => o.title)).toEqual(['Second', 'First']);
    expect(listOpportunities(db, { status: 'completed' }).map((o) => o.title)).toEqual(['Second']);
  });
});
