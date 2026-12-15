import type { Opportunity } from '../../shared/opportunity';
import { expectedHourlyValue } from '../../shared/scoring';
import { daysUntilExpiration } from './format';

export type DashboardSort = 'score' | 'reward' | 'quickest' | 'newest' | 'expiring';

function byScoreDesc(a: Opportunity, b: Opportunity): number {
  if (a.score === null && b.score !== null) return 1;
  if (a.score !== null && b.score === null) return -1;
  if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
  return 0;
}

function byRewardDesc(a: Opportunity, b: Opportunity): number {
  return b.reward - a.reward || byScoreDesc(a, b);
}

function byNewestDesc(a: Opportunity, b: Opportunity): number {
  const created = b.createdAt.localeCompare(a.createdAt);
  return created !== 0 ? created : a.title.localeCompare(b.title);
}

function expirationTime(opportunity: Opportunity): number | null {
  if (opportunity.expiration === null) {
    return null;
  }
  const time = Date.parse(opportunity.expiration);
  return Number.isFinite(time) ? time : null;
}

function byExpiringAsc(a: Opportunity, b: Opportunity): number {
  const ea = expirationTime(a);
  const eb = expirationTime(b);
  if (ea === null && eb === null) return byScoreDesc(a, b);
  if (ea === null) return 1;
  if (eb === null) return -1;
  return ea - eb || byScoreDesc(a, b);
}

export function sortOpportunities(items: Opportunity[], sort: DashboardSort): Opportunity[] {
  const sorted = [...items];
  switch (sort) {
    case 'reward':
      return sorted.sort(byRewardDesc);
    case 'quickest':
      return sorted.sort((a, b) => {
        const ma = a.estimatedMinutes > 0 ? a.estimatedMinutes : Number.POSITIVE_INFINITY;
        const mb = b.estimatedMinutes > 0 ? b.estimatedMinutes : Number.POSITIVE_INFINITY;
        return ma - mb || byScoreDesc(a, b);
      });
    case 'newest':
      return sorted.sort(byNewestDesc);
    case 'expiring':
      return sorted.sort(byExpiringAsc);
    case 'score':
    default:
      return sorted.sort((a, b) => byScoreDesc(a, b) || byRewardDesc(a, b));
  }
}

export function topByScore(
  items: Opportunity[],
  limit = 5,
  preferredCountry?: string,
): Opportunity[] {
  const pref = preferredCountry?.trim().toUpperCase() || null;
  return items
    .filter((o) => o.score !== null)
    .sort((a, b) => {
      const byScore = byScoreDesc(a, b);
      if (byScore !== 0 || !pref) {
        return byScore || byRewardDesc(a, b);
      }
      const aMatch = a.country.toUpperCase() === pref ? 0 : 1;
      const bMatch = b.country.toUpperCase() === pref ? 0 : 1;
      return aMatch - bMatch || byRewardDesc(a, b);
    })
    .slice(0, limit);
}

export function highestReward(items: Opportunity[], limit = 5): Opportunity[] {
  return [...items].sort(byRewardDesc).slice(0, limit);
}

export function quickestMoney(items: Opportunity[], limit = 5): Opportunity[] {
  return items
    .filter((o) => o.score !== null && o.estimatedMinutes > 0)
    .sort((a, b) => a.estimatedMinutes - b.estimatedMinutes || byScoreDesc(a, b))
    .slice(0, limit);
}

export function expiringSoon(
  items: Opportunity[],
  now: Date | string = new Date(),
  limit = 5,
): Opportunity[] {
  return items
    .filter((o) => {
      const days = daysUntilExpiration(o.expiration, now);
      return days !== null && days >= 0;
    })
    .sort(byExpiringAsc)
    .slice(0, limit);
}

export function contentOpportunities(items: Opportunity[], limit = 5): Opportunity[] {
  return sortOpportunities(
    items.filter((o) => o.category.toLowerCase() === 'content'),
    'score',
  ).slice(0, limit);
}

export function recentlyAdded(items: Opportunity[], limit = 5): Opportunity[] {
  return [...items].sort(byNewestDesc).slice(0, limit);
}

export interface DashboardStats {
  open: number;
  completed: number;
  ignored: number;
  favorites: number;
  scored: number;
  potentialReward: number;
  expiringSoon: number;
  /** Mean expected $/hour over open items with a computable hourly value (0 = none). */
  avgHourlyValue: number;
}

export function computeStats(
  items: Opportunity[],
  now: Date | string = new Date(),
): DashboardStats {
  const stats: DashboardStats = {
    open: 0,
    completed: 0,
    ignored: 0,
    favorites: 0,
    scored: 0,
    potentialReward: 0,
    expiringSoon: 0,
    avgHourlyValue: 0,
  };
  let hourlySum = 0;
  let hourlyCount = 0;
  for (const item of items) {
    if (item.status === 'open') stats.open += 1;
    if (item.status === 'completed') stats.completed += 1;
    if (item.status === 'ignored') stats.ignored += 1;
    if (item.status === 'favorite') stats.favorites += 1;
    if (item.score !== null) stats.scored += 1;
    if (item.status === 'open') {
      stats.potentialReward += item.reward;
      const hourly = expectedHourlyValue(item);
      if (hourly !== null) {
        hourlySum += hourly;
        hourlyCount += 1;
      }
    }
    const days = daysUntilExpiration(item.expiration, now);
    if (item.status === 'open' && days !== null && days >= 0 && days <= 7) {
      stats.expiringSoon += 1;
    }
  }
  stats.avgHourlyValue = hourlyCount > 0 ? hourlySum / hourlyCount : 0;
  return stats;
}
