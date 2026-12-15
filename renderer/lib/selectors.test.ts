import { describe, expect, it } from 'vitest';
import type { Opportunity } from '../../shared/opportunity';
import {
  computeStats,
  contentOpportunities,
  expiringSoon,
  highestReward,
  quickestMoney,
  recentlyAdded,
  sortOpportunities,
  topByScore,
} from './selectors';

const NOW = '2026-12-14T12:00:00.000Z';

function sample(overrides: Partial<Opportunity>): Opportunity {
  return {
    id: 'x',
    title: 'Item',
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
    score: 2.5,
    status: 'open',
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
    ...overrides,
  };
}

const quick = sample({ id: 'quick', title: 'Quick', reward: 100, score: 2.5 });
const big = sample({
  id: 'big',
  title: 'Big',
  reward: 300,
  estimatedMinutes: 120,
  difficulty: 3,
  score: 0.83,
  expiration: '2026-12-20',
  createdAt: '2026-12-13T00:00:00.000Z',
});
const mystery = sample({
  id: 'mystery',
  title: 'Mystery',
  reward: 10,
  estimatedMinutes: 0,
  difficulty: 0,
  risk: 0,
  score: null,
  createdAt: '2026-12-12T00:00:00.000Z',
});
const done = sample({
  id: 'done',
  title: 'Done',
  reward: 50,
  score: 5,
  status: 'completed',
  expiration: '2026-01-01',
  createdAt: '2026-12-11T00:00:00.000Z',
});

const all = [mystery, big, quick, done];

describe('dashboard selectors', () => {
  it('topByScore excludes unscored and sorts desc', () => {
    expect(topByScore(all).map((o) => o.id)).toEqual(['done', 'quick', 'big']);
  });

  it('highestReward sorts by reward', () => {
    expect(highestReward(all).map((o) => o.id)).toEqual(['big', 'quick', 'done', 'mystery']);
  });

  it('quickestMoney requires minutes and a score (minutes tie broken by score)', () => {
    // done and quick both take 20 min; done wins the tie on higher score.
    expect(quickestMoney(all).map((o) => o.id)).toEqual(['done', 'quick', 'big']);
  });

  it('expiringSoon only includes future expirations, soonest first', () => {
    expect(expiringSoon(all, NOW).map((o) => o.id)).toEqual(['big']);
  });

  it('recentlyAdded sorts by createdAt desc', () => {
    expect(recentlyAdded(all).map((o) => o.id)).toEqual(['quick', 'big', 'mystery', 'done']);
  });

  it('sortOpportunities quickest puts unspecified time last', () => {
    const sorted = sortOpportunities(all, 'quickest');
    expect(sorted[sorted.length - 1].id).toBe('mystery');
  });

  it('topByScore honors the country preference as a tiebreak', () => {
    const us = sample({ id: 'us', title: 'US deal', country: 'US', score: 2 });
    const ca = sample({ id: 'ca', title: 'CA deal', country: 'CA', score: 2 });
    expect(topByScore([us, ca], 5, 'CA').map((o) => o.id)).toEqual(['ca', 'us']);
    expect(topByScore([us, ca], 5, 'CA')).toHaveLength(2);
  });

  it('contentOpportunities filters Content category, best score first', () => {
    const topic = sample({
      id: 'topic',
      title: 'Video idea',
      category: 'Content',
      score: 9,
    });
    const other = sample({ id: 'other', title: 'Cash', category: 'Cashback', score: 99 });
    expect(contentOpportunities([other, topic, quick]).map((o) => o.id)).toEqual(['topic']);
  });

  it('computeStats counts statuses, scores, potential, and near expiries', () => {
    const stats = computeStats(all, NOW);
    expect(stats.open).toBe(3);
    expect(stats.completed).toBe(1);
    expect(stats.scored).toBe(3);
    expect(stats.potentialReward).toBe(410);
    expect(stats.expiringSoon).toBe(1);
    // Open hourly values: quick (100×.9)/(1/3h)=270, big (300×.9)/2h=135; mystery null, done excluded.
    expect(stats.avgHourlyValue).toBeCloseTo(202.5);
  });
});
