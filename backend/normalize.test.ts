import { describe, expect, it } from 'vitest';
import { computeDedupKeys, normalizeOpportunity, normalizeUrl, titleSimilarity } from './normalize';

const FIXED_NOW = '2026-12-14T00:00:00.000Z';
const opts = { now: () => FIXED_NOW };

describe('normalizeOpportunity', () => {
  it('normalizes a complete raw item with field aliases and currency strings', () => {
    const result = normalizeOpportunity(
      {
        title: '  Bank Bonus ',
        description: '  $300 checking bonus ',
        category: 'signup bonus',
        reward_value: '$300.00',
        reward_type: 'Cash',
        estimated_minutes: '30',
        difficulty: 2,
        risk: '1',
        country: 'us',
        requirements: ['Direct deposit', 'Keep open 90 days'],
        expiration_date: '2027-01-31',
        url: 'HTTPS://Example.com/Bonus/',
        source: 'Seed',
        tags: ['Bank', ' bank ', 'Checking'],
        status: 'OPEN',
      },
      opts,
    );
    expect(result.title).toBe('Bank Bonus');
    expect(result.category).toBe('Signup Bonus');
    expect(result.reward).toBe(300);
    expect(result.rewardType).toBe('cash');
    expect(result.estimatedMinutes).toBe(30);
    expect(result.difficulty).toBe(2);
    expect(result.risk).toBe(1);
    expect(result.country).toBe('US');
    expect(result.requirements).toBe('Direct deposit; Keep open 90 days');
    expect(result.expiration).toBe('2027-01-31T00:00:00.000Z');
    expect(result.url).toBe('https://example.com/Bonus');
    expect(result.source).toBe('seed');
    expect(result.tags).toEqual(['bank', 'checking']);
    expect(result.status).toBe('open');
    expect(result.score).toBeNull();
    expect(result.createdAt).toBe(FIXED_NOW);
    expect(result.updatedAt).toBe(FIXED_NOW);
  });

  it('applies documented defaults to a minimal item', () => {
    const result = normalizeOpportunity({ title: 'Quick survey' }, opts);
    expect(result.description).toBe('');
    expect(result.category).toBe('Other');
    expect(result.reward).toBe(0);
    expect(result.rewardType).toBe('cash');
    expect(result.estimatedMinutes).toBe(0);
    expect(result.difficulty).toBe(0);
    expect(result.risk).toBe(0);
    expect(result.country).toBe('');
    expect(result.requirements).toBe('');
    expect(result.expiration).toBeNull();
    expect(result.url).toBe('');
    expect(result.source).toBe('manual');
    expect(result.tags).toEqual([]);
    expect(result.status).toBe('open');
  });

  it('parses probability fractions and percents, null when unspecified/invalid', () => {
    expect(normalizeOpportunity({ title: 'X', probability: 0.5 }, opts).probability).toBe(0.5);
    expect(normalizeOpportunity({ title: 'X', probability: '75' }, opts).probability).toBe(0.75);
    expect(normalizeOpportunity({ title: 'X', probability: 0 }, opts).probability).toBeNull();
    expect(normalizeOpportunity({ title: 'X', probability: 'soon' }, opts).probability).toBeNull();
    expect(normalizeOpportunity({ title: 'X' }, opts).probability).toBeNull();
  });

  it('throws when the title is missing or blank', () => {
    expect(() => normalizeOpportunity({}, opts)).toThrow(/title is required/);
    expect(() => normalizeOpportunity({ title: '   ' }, opts)).toThrow(/title is required/);
    expect(() => normalizeOpportunity('nope' as never, opts)).toThrow(/must be an object/);
  });

  it('clamps invalid numerics and difficulty/risk to the 0..5 range', () => {
    const result = normalizeOpportunity(
      { title: 'X', reward: -50, estimatedMinutes: 'abc', difficulty: 99, risk: -3 },
      opts,
    );
    expect(result.reward).toBe(0);
    expect(result.estimatedMinutes).toBe(0);
    expect(result.difficulty).toBe(5);
    expect(result.risk).toBe(0);
  });

  it('canonicalizes the Content category case-insensitively', () => {
    expect(normalizeOpportunity({ title: 'X', category: 'content' }, opts).category).toBe(
      'Content',
    );
  });

  it('maps unknown categories to Other and unknown statuses to open', () => {
    const result = normalizeOpportunity(
      { title: 'X', category: 'Something New', status: 'archived' },
      opts,
    );
    expect(result.category).toBe('Other');
    expect(result.status).toBe('open');
  });

  it('drops invalid URLs and expirations instead of failing', () => {
    const result = normalizeOpportunity(
      { title: 'X', url: 'not a url', expiration: 'whenever' },
      opts,
    );
    expect(result.url).toBe('');
    expect(result.expiration).toBeNull();
  });

  it('prefers the options source and parses comma-separated tags', () => {
    const result = normalizeOpportunity(
      { title: 'X', source: 'RawSource', tags: 'One, two,ONE' },
      { ...opts, source: 'seed' },
    );
    expect(result.source).toBe('seed');
    expect(result.tags).toEqual(['one', 'two']);
  });
});

describe('normalizeUrl', () => {
  it('adds a missing protocol, lowercases the host, strips fragment/trailing slash', () => {
    expect(normalizeUrl('Example.com/Offer/#details')).toBe('https://example.com/Offer');
    expect(normalizeUrl('https://example.com/a/?x=1#y')).toBe('https://example.com/a?x=1');
  });

  it('strips tracking params and sorts the rest (dedup v2)', () => {
    expect(
      normalizeUrl('https://Example.com/Offer/?utm_source=news&b=2&fbclid=abc&a=1&utm_medium=x'),
    ).toBe('https://example.com/Offer?a=1&b=2');
    expect(normalizeUrl('https://example.com/x?gclid=zzz')).toBe('https://example.com/x');
  });
});

describe('titleSimilarity', () => {
  it('scores identical and reordered titles as 1, distinct titles low', () => {
    expect(titleSimilarity('Bank Signup Bonus', 'bank signup bonus')).toBe(1);
    expect(titleSimilarity('Bonus Signup Bank', 'Bank Signup Bonus')).toBe(1);
    expect(titleSimilarity('Income Taxes', 'Automatic Enrollment Requirements')).toBeLessThan(0.5);
    expect(titleSimilarity('The Cashback Card', 'Cashback Card')).toBe(1);
  });
});

describe('computeDedupKeys', () => {
  it('lowercases and collapses whitespace for identity comparison', () => {
    const keys = computeDedupKeys({
      url: 'https://Example.com/A',
      source: ' SEED ',
      title: 'My   Offer',
    });
    expect(keys.urlKey).toBe('https://example.com/a');
    expect(keys.sourceKey).toBe('seed');
    expect(keys.titleKey).toBe('my offer');
  });
});
