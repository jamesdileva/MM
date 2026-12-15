import type Database from 'better-sqlite3';
import type { Opportunity, OpportunityStatus } from '../shared/opportunity';
import {
  listAllOpportunities,
  updateOpportunityScore,
  updateOpportunityStatus,
} from './opportunities';
import { scoreOpportunity, withScore } from './scoring';

export interface OpportunityFilter {
  /** Case-insensitive substring across title, description, requirements, tags, category. */
  keyword?: string;
  /** Exact match, case-insensitive. */
  category?: string;
  /** Exact match, case-insensitive. */
  source?: string;
  /** Exact match, case-insensitive. */
  country?: string;
  status?: OpportunityStatus;
  /** Inclusive reward bounds. */
  minReward?: number;
  maxReward?: number;
  /** Inclusive upper bounds. Unspecified (0) values are excluded when a bound is set. */
  maxMinutes?: number;
  maxDifficulty?: number;
  maxRisk?: number;
  /** Only opportunities expiring at or before this ISO/date value. Unparseable bounds match nothing. */
  expiresBefore?: string;
  /** Only opportunities expiring within this many days from `now` (not yet expired). */
  expiringWithinDays?: number;
  /** Minimum computed v1 score; unscored (null) never matches. */
  minScore?: number;
  /** Injectable clock (ISO string) for expiry-window filters; defaults to real now. */
  now?: string;
}

export interface EngineOptions {
  now?: () => string;
}

function parseInstant(value: string | undefined): number {
  if (!value) {
    return Date.now();
  }
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : Date.now();
}

function matchesTextFilter(actual: string, filterValue: string | undefined): boolean {
  if (filterValue === undefined || filterValue.trim() === '') {
    return true;
  }
  return actual.trim().toLowerCase() === filterValue.trim().toLowerCase();
}

function matchesKeyword(opportunity: Opportunity, keyword: string | undefined): boolean {
  if (keyword === undefined || keyword.trim() === '') {
    return true;
  }
  const haystack = [
    opportunity.title,
    opportunity.description,
    opportunity.requirements,
    opportunity.category,
    opportunity.tags.join(' '),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(keyword.trim().toLowerCase());
}

function matchesExpiration(
  opportunity: Opportunity,
  filter: OpportunityFilter,
  nowMs: number,
): boolean {
  if (filter.expiresBefore !== undefined) {
    const bound = Date.parse(filter.expiresBefore);
    if (!Number.isFinite(bound) || opportunity.expiration === null) {
      return false;
    }
    if (Date.parse(opportunity.expiration) > bound) {
      return false;
    }
  }
  if (filter.expiringWithinDays !== undefined) {
    const days = filter.expiringWithinDays;
    if (!Number.isFinite(days) || days < 0 || opportunity.expiration === null) {
      return false;
    }
    const expiresAt = Date.parse(opportunity.expiration);
    const windowEnd = nowMs + days * 24 * 60 * 60 * 1000;
    if (expiresAt < nowMs || expiresAt > windowEnd) {
      return false;
    }
  }
  return true;
}

function matchesFilter(
  opportunity: Opportunity,
  filter: OpportunityFilter,
  nowMs: number,
): boolean {
  if (!matchesTextFilter(opportunity.category, filter.category)) return false;
  if (!matchesTextFilter(opportunity.source, filter.source)) return false;
  if (!matchesTextFilter(opportunity.country, filter.country)) return false;
  if (filter.status !== undefined && opportunity.status !== filter.status) return false;
  if (!matchesKeyword(opportunity, filter.keyword)) return false;

  if (filter.minReward !== undefined && opportunity.reward < filter.minReward) return false;
  if (filter.maxReward !== undefined && opportunity.reward > filter.maxReward) return false;
  if (
    filter.maxMinutes !== undefined &&
    (opportunity.estimatedMinutes <= 0 || opportunity.estimatedMinutes > filter.maxMinutes)
  ) {
    return false;
  }
  if (
    filter.maxDifficulty !== undefined &&
    (opportunity.difficulty <= 0 || opportunity.difficulty > filter.maxDifficulty)
  ) {
    return false;
  }
  if (
    filter.maxRisk !== undefined &&
    (opportunity.risk <= 0 || opportunity.risk > filter.maxRisk)
  ) {
    return false;
  }
  if (!matchesExpiration(opportunity, filter, nowMs)) return false;
  if (
    filter.minScore !== undefined &&
    (opportunity.score === null || opportunity.score < filter.minScore)
  ) {
    return false;
  }
  return true;
}

function compareScored(a: Opportunity, b: Opportunity): number {
  if (a.score === null && b.score !== null) return 1;
  if (a.score !== null && b.score === null) return -1;
  if (a.score !== null && b.score !== null && a.score !== b.score) {
    return b.score - a.score;
  }
  if (a.reward !== b.reward) return b.reward - a.reward;
  if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
  return a.id.localeCompare(b.id);
}

/**
 * Opportunity Engine read path: loads everything, computes v1 scores
 * on read (the stored column is only a snapshot), filters, and sorts
 * best-first with unscored items last.
 */
export function searchOpportunities(
  db: Database.Database,
  filter: OpportunityFilter = {},
): Opportunity[] {
  const nowMs = parseInstant(filter.now);
  return listAllOpportunities(db)
    .map(withScore)
    .filter((opportunity) => matchesFilter(opportunity, filter, nowMs))
    .sort(compareScored);
}

/** Sets status (open/completed/ignored/favorite); undefined when the id is unknown. */
export function setOpportunityStatus(
  db: Database.Database,
  id: string,
  status: OpportunityStatus,
  options: EngineOptions = {},
): Opportunity | undefined {
  return updateOpportunityStatus(db, id, status, options.now?.());
}

export interface RescoreSummary {
  scored: number;
  unscored: number;
  /** Rows whose stored snapshot actually changed. */
  updated: number;
}

/** Recomputes every score and persists only changed snapshots. */
export function rescoreAll(db: Database.Database, options: EngineOptions = {}): RescoreSummary {
  const stamp = options.now?.() ?? new Date().toISOString();
  let scored = 0;
  let unscored = 0;
  let updated = 0;
  for (const opportunity of listAllOpportunities(db)) {
    const score = scoreOpportunity(opportunity);
    if (score === null) {
      unscored += 1;
    } else {
      scored += 1;
    }
    if (updateOpportunityScore(db, opportunity.id, score, stamp)) {
      updated += 1;
    }
  }
  return { scored, unscored, updated };
}
