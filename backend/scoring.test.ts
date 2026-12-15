import { describe, expect, it } from 'vitest';
import {
  expectedHourlyValue,
  probabilityForCategory,
  scoreOpportunity,
  withScore,
} from './scoring';
import type { Opportunity } from '../shared/opportunity';

const base: Opportunity = {
  id: '1',
  title: 'T',
  description: '',
  category: 'Cashback',
  reward: 100,
  rewardType: 'cash',
  estimatedMinutes: 20,
  difficulty: 2,
  risk: 1,
  country: 'US',
  requirements: '',
  expiration: null,
  url: '',
  source: 'seed',
  tags: [],
  probability: null,
  score: null,
  status: 'open',
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
};

describe('scoreOpportunity (v2 with v1 fallback)', () => {
  it('falls back to the v1 formula when risk is unspecified', () => {
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: 20, difficulty: 2 })).toBe(2.5);
    expect(scoreOpportunity({ reward: 300, estimatedMinutes: 45, difficulty: 2 })).toBeCloseTo(
      300 / 90,
    );
    expect(scoreOpportunity({ reward: 1, estimatedMinutes: 1, difficulty: 1 })).toBe(1);
  });

  it('applies probability and risk in v2', () => {
    // Cashback prior 0.9: (100 × 0.9) / (20 × 2 × 2) = 1.125
    expect(
      scoreOpportunity({
        reward: 100,
        estimatedMinutes: 20,
        difficulty: 2,
        risk: 2,
        category: 'Cashback',
      }),
    ).toBeCloseTo(1.125);
    // Airdrop prior 0.4, risk 4: (50 × 0.4) / (30 × 3 × 4) ≈ 0.0556
    expect(
      scoreOpportunity({
        reward: 50,
        estimatedMinutes: 30,
        difficulty: 3,
        risk: 4,
        category: 'Airdrop',
      }),
    ).toBeCloseTo(20 / 360);
    // Unknown category uses the 0.7 prior.
    expect(probabilityForCategory('Something Else')).toBe(0.7);
    expect(probabilityForCategory('cashback')).toBe(0.9);
    expect(probabilityForCategory('Content')).toBe(0.6);
  });

  it('returns null (unscored) for zero/negative reward, time, or difficulty', () => {
    expect(scoreOpportunity({ reward: 0, estimatedMinutes: 20, difficulty: 2 })).toBeNull();
    expect(scoreOpportunity({ reward: -10, estimatedMinutes: 20, difficulty: 2 })).toBeNull();
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: 0, difficulty: 2 })).toBeNull();
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: -5, difficulty: 2 })).toBeNull();
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: 20, difficulty: 0 })).toBeNull();
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: 20, difficulty: -1 })).toBeNull();
  });

  it('returns null for non-finite inputs', () => {
    expect(scoreOpportunity({ reward: NaN, estimatedMinutes: 20, difficulty: 2 })).toBeNull();
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: Infinity, difficulty: 2 })).toBeNull();
  });
});

describe('per-item probability override + hourly value', () => {
  it('user probability overrides the category prior', () => {
    const input = {
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      risk: 1,
      category: 'Cashback',
      probability: 0.25,
    };
    // (100 × 0.25) / (20 × 2 × 1) = 0.625 (prior 0.9 would give 2.25)
    expect(scoreOpportunity(input)).toBeCloseTo(0.625);
    expect(scoreOpportunity({ ...input, probability: null })).toBeCloseTo(2.25);
  });

  it('expectedHourlyValue probability-weights reward over hours', () => {
    expect(
      expectedHourlyValue({ reward: 100, estimatedMinutes: 20, category: 'Cashback' }),
    ).toBeCloseTo(270);
    expect(expectedHourlyValue({ reward: 0, estimatedMinutes: 20 })).toBeNull();
    expect(expectedHourlyValue({ reward: 10, estimatedMinutes: 0 })).toBeNull();
  });
});

describe('withScore', () => {
  it('stamps the computed score without mutating the input', () => {
    const scored = withScore(base);
    // Cashback prior 0.9, risk 1: (100 × 0.9) / (20 × 2 × 1) = 2.25
    expect(scored.score).toBeCloseTo(2.25);
    expect(base.score).toBeNull();
  });

  it('leaves unscorable opportunities null', () => {
    expect(withScore({ ...base, difficulty: 0 }).score).toBeNull();
  });
});
