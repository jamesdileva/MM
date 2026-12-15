import type Database from 'better-sqlite3';
import type {
  CategoryTrend,
  PossibleDuplicatePair,
  Recommendation,
  RecommendationsSummary,
} from '../shared/recommendations';
import type { Opportunity } from '../shared/opportunity';
import { expectedHourlyValue, withScore } from './scoring';
import { listAllOpportunities } from './opportunities';
import {
  POSSIBLE_DUPLICATE_SIMILARITY,
  titleSimilarity,
} from './normalize';
import { getSettingValue, getSettings, setSettingValue } from './settings';
import { getTrendClusters } from './contentTrends';

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS,
  );
}

function daysUntil(expiration: string | null, now: Date): number | null {
  if (expiration === null) {
    return null;
  }
  const expires = new Date(expiration);
  if (!Number.isFinite(expires.getTime())) {
    return null;
  }
  return utcDayNumber(expires) - utcDayNumber(now);
}

/**
 * Content-aware adjustment used only for recommendation ranking:
 * demand velocity boosts, similar-title competition discounts.
 * Non-Content items and unscored items pass through unchanged.
 */
export function adjustContentScore(
  opportunity: Opportunity,
  factors: { demandDelta: number; similarCount: number },
): number | null {
  if (opportunity.score === null) {
    return null;
  }
  if (opportunity.category.toLowerCase() !== 'content') {
    return opportunity.score;
  }
  const demandDelta = Math.max(-2, Math.min(5, factors.demandDelta));
  const demandFactor = 1 + demandDelta * 0.1;
  const competitionFactor = 1 / (1 + Math.max(0, factors.similarCount) * 0.15);
  return opportunity.score * demandFactor * competitionFactor;
}

function contentTokens(opportunity: Opportunity): Set<string> {
  const tokens = new Set<string>(opportunity.title.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  for (const tag of opportunity.tags) {
    for (const token of tag.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      tokens.add(token);
    }
  }
  return tokens;
}

function byScore(a: Opportunity, b: Opportunity): number {
  if (a.score === null && b.score !== null) return 1;
  if (a.score !== null && b.score === null) return -1;
  if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
  return b.reward - a.reward;
}

/**
 * Deterministic, explainable recommendations over open items:
 * top score → expiring soon → quick-win hourly → country preference →
 * completed-category affinity, then filled by score. Reasons accumulate.
 */
export function getRecommendations(
  db: Database.Database,
  options: { limit?: number; now?: Date | string; preferredCountry?: string } = {},
): Recommendation[] {
  const limit = options.limit && options.limit > 0 ? Math.floor(options.limit) : 5;
  const now =
    options.now instanceof Date
      ? options.now
      : new Date(options.now ?? Date.now());
  const preferredCountry = (
    options.preferredCountry ?? getSettings(db).country
  )
    .trim()
    .toUpperCase();

  const all = listAllOpportunities(db).map(withScore);
  const open = all.filter((o) => o.status === 'open');
  const scoredOpen = open.filter((o) => o.score !== null).sort(byScore);

  const selected: Recommendation[] = [];
  const byId = new Map<string, Recommendation>();
  const add = (opportunity: Opportunity, reason: string): void => {
    const existing = byId.get(opportunity.id);
    if (existing) {
      if (!existing.reasons.includes(reason)) {
        existing.reasons.push(reason);
      }
      return;
    }
    const recommendation: Recommendation = { opportunity, reasons: [reason] };
    byId.set(opportunity.id, recommendation);
    selected.push(recommendation);
  };

  for (const item of scoredOpen.slice(0, limit)) {
    add(item, `High score ${(item.score as number).toFixed(2)}`);
  }

  const expiring = open
    .map((o) => ({ opportunity: o, days: daysUntil(o.expiration, now) }))
    .filter((x) => x.days !== null && x.days >= 0 && x.days <= 7)
    .sort((a, b) => (a.days as number) - (b.days as number));
  for (const { opportunity, days } of expiring) {
    add(opportunity, `Expires in ${days}d`);
  }

  const quickWins = open
    .map((o) => ({ opportunity: o, hourly: expectedHourlyValue(o) }))
    .filter((x) => x.hourly !== null)
    .sort((a, b) => (b.hourly as number) - (a.hourly as number));
  if (quickWins.length > 0) {
    const top = quickWins[0];
    add(top.opportunity, `Quick win: ~$${(top.hourly as number).toFixed(2)}/hr est.`);
  }

  // Content-aware rule: demand velocity boosts, similar-title competition discounts.
  const demandByToken = new Map(
    getTrendClusters(db, { now }).map((cluster) => [cluster.key, cluster.delta]),
  );
  const contentCandidates = open
    .filter((o) => o.category.toLowerCase() === 'content' && o.score !== null)
    .map((opportunity) => {
      const tokens = contentTokens(opportunity);
      let demandDelta = 0;
      for (const token of tokens) {
        demandDelta = Math.max(demandDelta, demandByToken.get(token) ?? 0);
      }
      const similarCount = open.filter(
        (other) =>
          other.id !== opportunity.id &&
          titleSimilarity(opportunity.title, other.title) >= POSSIBLE_DUPLICATE_SIMILARITY,
      ).length;
      return {
        opportunity,
        demandDelta,
        similarCount,
        adjusted: adjustContentScore(opportunity, { demandDelta, similarCount }),
      };
    })
    .filter((x) => x.adjusted !== null)
    .sort((a, b) => (b.adjusted as number) - (a.adjusted as number));
  if (contentCandidates.length > 0) {
    const top = contentCandidates[0];
    const adjustedCopy = { ...top.opportunity, score: top.adjusted as number };
    const existing = byId.get(adjustedCopy.id);
    if (existing) {
      existing.opportunity = adjustedCopy;
    }
    add(
      adjustedCopy,
      `Content idea · demand ${top.demandDelta >= 0 ? '+' : ''}${top.demandDelta} this week · ` +
        `adjusted score ${(top.adjusted as number).toFixed(2)} (base ${(top.opportunity.score as number).toFixed(2)})`,
    );
  }

  if (preferredCountry) {
    const match = scoredOpen.find(
      (o) => o.country.toUpperCase() === preferredCountry,
    );
    if (match) {
      add(match, `Matches your country preference (${preferredCountry})`);
    }
  }

  const completedByCategory = new Map<string, number>();
  for (const item of all) {
    if (item.status === 'completed') {
      completedByCategory.set(
        item.category,
        (completedByCategory.get(item.category) ?? 0) + 1,
      );
    }
  }
  const affinityCategories = [...completedByCategory.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  for (const [category, count] of affinityCategories) {
    const candidate = scoredOpen.find((o) => o.category === category);
    if (candidate) {
      add(candidate, `You've completed ${count} in ${category} before`);
      break;
    }
  }

  for (const item of scoredOpen) {
    if (selected.length >= limit) {
      break;
    }
    add(item, `High score ${(item.score as number).toFixed(2)}`);
  }

  return selected.slice(0, limit);
}

export function getCategoryTrends(
  db: Database.Database,
  options: { now?: Date | string } = {},
): CategoryTrend[] {
  const now =
    options.now instanceof Date
      ? options.now
      : new Date(options.now ?? Date.now());
  const nowMs = now.getTime();
  const counts = new Map<string, CategoryTrend>();

  for (const item of listAllOpportunities(db)) {
    const created = Date.parse(item.createdAt);
    if (!Number.isFinite(created)) {
      continue;
    }
    let trend = counts.get(item.category);
    if (!trend) {
      trend = {
        category: item.category,
        last7Days: 0,
        prior7Days: 0,
        delta: 0,
      };
      counts.set(item.category, trend);
    }
    if (created >= nowMs - 7 * DAY_MS && created <= nowMs) {
      trend.last7Days += 1;
    } else if (created >= nowMs - 14 * DAY_MS && created < nowMs - 7 * DAY_MS) {
      trend.prior7Days += 1;
    }
  }

  return [...counts.values()]
    .map((trend) => ({ ...trend, delta: trend.last7Days - trend.prior7Days }))
    .sort((a, b) => b.delta - a.delta || b.last7Days - a.last7Days || a.category.localeCompare(b.category));
}

export function getRecommendationsSummary(
  db: Database.Database,
  options: { now?: Date | string } = {},
): RecommendationsSummary {
  return {
    recommendations: getRecommendations(db, options),
    trends: getCategoryTrends(db, options),
  };
}

const DISMISSED_PREFIX = 'duplicate-dismissed:';

export function findPossibleDuplicates(db: Database.Database): PossibleDuplicatePair[] {
  const items = listAllOpportunities(db);
  const pairs: PossibleDuplicatePair[] = [];

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i];
      const b = items[j];
      if (a.source.toLowerCase() !== b.source.toLowerCase()) {
        continue;
      }
      const similarity = titleSimilarity(a.title, b.title);
      if (similarity < POSSIBLE_DUPLICATE_SIMILARITY) {
        continue;
      }
      const ids = [a.id, b.id].sort();
      const fingerprint = ids.join('|');
      if (getSettingValue(db, `${DISMISSED_PREFIX}${fingerprint}`) !== null) {
        continue;
      }
      pairs.push({
        fingerprint,
        firstId: a.id,
        firstTitle: a.title,
        secondId: b.id,
        secondTitle: b.title,
        similarity,
      });
    }
  }

  return pairs.sort(
    (x, y) =>
      y.similarity - x.similarity ||
      x.firstTitle.localeCompare(y.firstTitle) ||
      x.secondTitle.localeCompare(y.secondTitle),
  );
}

export function dismissPossibleDuplicate(
  db: Database.Database,
  fingerprint: string,
): PossibleDuplicatePair[] {
  if (typeof fingerprint !== 'string' || !fingerprint.includes('|')) {
    throw new Error('Invalid possible-duplicate fingerprint');
  }
  setSettingValue(db, `${DISMISSED_PREFIX}${fingerprint}`, '1');
  return findPossibleDuplicates(db);
}
