import { describe, expect, it } from 'vitest';
import {
  daysUntilExpiration,
  formatExpiration,
  formatHourlyValue,
  formatLevel,
  formatMinutes,
  formatReward,
  formatScore,
} from './format';

const NOW = '2026-12-14T12:00:00.000Z';

describe('formatReward', () => {
  it('formats cash rewards as USD', () => {
    expect(formatReward({ reward: 300, rewardType: 'cash' })).toBe('$300');
    expect(formatReward({ reward: 12.5, rewardType: 'cashback' })).toBe('$12.50');
  });

  it('handles points and informational items', () => {
    expect(formatReward({ reward: 500, rewardType: 'points' })).toBe('500 pts');
    expect(formatReward({ reward: 0, rewardType: 'information' })).toBe('Info only');
  });

  it('reports unknown for zero rewards', () => {
    expect(formatReward({ reward: 0, rewardType: 'cash' })).toBe('Unknown');
  });

  it('honors the configured currency and falls back to USD for invalid codes', () => {
    expect(formatReward({ reward: 300, rewardType: 'cash' }, 'EUR')).toBe('€300');
    expect(formatReward({ reward: 300, rewardType: 'cash' }, '')).toBe('$300');
  });
});

describe('formatHourlyValue', () => {
  it('probability-weights hourly value and honors overrides', () => {
    const base = { reward: 100, estimatedMinutes: 20, category: 'Cashback', probability: null };
    expect(formatHourlyValue(base)).toBe('$270/hr');
    expect(formatHourlyValue({ ...base, probability: 0.25 })).toBe('$75/hr');
    expect(formatHourlyValue({ ...base, estimatedMinutes: 0 })).toBe('—');
  });
});

describe('formatMinutes / formatLevel / formatScore', () => {
  it('formats durations compactly', () => {
    expect(formatMinutes(0)).toBe('Time unknown');
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(60)).toBe('1h');
    expect(formatMinutes(90)).toBe('1h 30m');
  });

  it('formats levels and scores', () => {
    expect(formatLevel(0)).toBe('Unknown');
    expect(formatLevel(3)).toBe('3/5');
    expect(formatScore(null)).toBe('—');
    expect(formatScore(2.5)).toBe('2.50');
  });
});

describe('expiration formatting', () => {
  it('computes whole calendar days', () => {
    expect(daysUntilExpiration('2026-12-20', NOW)).toBe(6);
    expect(daysUntilExpiration('2026-12-14', NOW)).toBe(0);
    expect(daysUntilExpiration('2026-12-01', NOW)).toBe(-13);
    expect(daysUntilExpiration(null, NOW)).toBeNull();
  });

  it('renders friendly expiration labels', () => {
    expect(formatExpiration(null, NOW)).toBe('No expiration');
    expect(formatExpiration('2026-12-14', NOW)).toContain('Expires today');
    expect(formatExpiration('2026-12-15', NOW)).toContain('Expires tomorrow');
    expect(formatExpiration('2026-12-20', NOW)).toBe('Expires in 6d (2026-12-20)');
    expect(formatExpiration('2026-12-13', NOW)).toBe('Expired 1d ago (2026-12-13)');
  });
});
