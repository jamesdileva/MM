/** IPC channel names + bridge types shared by main, preload, and renderer. */

import type { Opportunity, OpportunityStatus } from './opportunity';
import type { ScraperRunSummary } from './scraper';

export const DbPingChannel = 'db:ping';
export const OpportunitiesListChannel = 'opportunities:list';
export const OpportunitiesSearchChannel = 'opportunities:search';
export const OpportunitiesSetStatusChannel = 'opportunities:set-status';
export const ScrapersRunChannel = 'scrapers:run';

/**
 * Engine search filter (Sprint 2 semantics live in backend/engine.ts).
 * Defined here so renderer, preload, main, and engine share one shape.
 */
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

export interface DbPingResult {
  initialized: boolean;
  schemaVersion: number;
}

export interface MoneyOSBridge {
  pingDb: () => Promise<DbPingResult>;
  listOpportunities: () => Promise<Opportunity[]>;
  searchOpportunities: (filter: OpportunityFilter) => Promise<Opportunity[]>;
  setOpportunityStatus: (id: string, status: OpportunityStatus) => Promise<Opportunity | null>;
  runScrapers: () => Promise<ScraperRunSummary[]>;
}

declare global {
  interface Window {
    moneyOS?: MoneyOSBridge;
  }
}
