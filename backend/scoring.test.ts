import { describe, expect, it } from 'vitest';
import { scoreOpportunity, withScore } from './scoring';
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
  score: null,
  status: 'open',
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
};

describe('scoreOpportunity (v1: reward / (minutes × difficulty))', () => {
  it('computes the v1 formula', () => {
    expect(scoreOpportunity({ reward: 100, estimatedMinutes: 20, difficulty: 2 })).toBe(2.5);
    expect(scoreOpportunity({ reward: 300, estimatedMinutes: 45, difficulty: 2 })).toBeCloseTo(
      300 / 90,
    );
    expect(scoreOpportunity({ reward: 1, estimatedMinutes: 1, difficulty: 1 })).toBe(1);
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
    expect(
      scoreOpportunity({ reward: 100, estimatedMinutes: Infinity, difficulty: 2 }),
    ).toBeNull();
  });
});

describe('withScore', () => {
  it('stamps the computed score without mutating the input', () => {
    const scored = withScore(base);
    expect(scored.score).toBe(2.5);
    expect(base.score).toBeNull();
  });

  it('leaves unscorable opportunities null', () => {
    expect(withScore({ ...base, difficulty: 0 }).score).toBeNull();
  });
});
