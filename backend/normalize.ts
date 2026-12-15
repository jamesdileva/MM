import type { Opportunity, OpportunityStatus } from '../shared/opportunity';

/** Raw, untrusted opportunity data (seed JSON, manual entry, future scrapers). */
export interface RawOpportunityInput {
  [key: string]: unknown;
}

export interface NormalizeOptions {
  /** Source name to stamp when the raw item has none (or to force). */
  source?: string;
  /** Clock for created/updated timestamps; injectable for deterministic tests. */
  now?: () => string;
}

/** Opportunity without its database-assigned id. */
export type NormalizedOpportunity = Omit<Opportunity, 'id'>;

const KNOWN_CATEGORIES = [
  'Signup Bonus',
  'Cashback',
  'Reward Program',
  'Crypto',
  'Airdrop',
  'Government',
  'Tax',
  'Class Action',
  'Refund',
  'Survey',
  'Referral',
  'Marketplace',
  'Coupon',
  'Investment',
  'Education',
  'Software',
  'Other',
];

const STATUSES: OpportunityStatus[] = ['open', 'completed', 'ignored', 'favorite'];

function pick(raw: RawOpportunityInput, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = raw[key];
    if (value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Parses numbers and currency-ish strings ("$25.00", "1,000"); NaN when unusable. */
function parseNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[$,%]/g, '').trim();
    if (cleaned === '') {
      return NaN;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function nonNegative(value: unknown): number {
  const parsed = parseNumber(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function clampScoreComponent(value: unknown): number {
  const parsed = parseNumber(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    // 0 means "unspecified" downstream (scoring treats it as unscored).
    return 0;
  }
  return Math.min(parsed, 5);
}

function parseCategory(value: unknown): string {
  const text = asTrimmedString(value);
  if (text === '') {
    return 'Other';
  }
  const match = KNOWN_CATEGORIES.find((c) => c.toLowerCase() === text.toLowerCase());
  return match ?? 'Other';
}

export function normalizeUrl(value: unknown): string {
  const text = asTrimmedString(value);
  if (text === '') {
    return '';
  }
  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
    const parsed = new URL(withProtocol);
    parsed.hash = '';
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function parseExpiration(value: unknown): string | null {
  const text = asTrimmedString(value);
  if (text === '') {
    return null;
  }
  const time = Date.parse(text);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function parseTags(value: unknown): string[] {
  let items: string[] = [];
  if (Array.isArray(value)) {
    items = value.map((v) => String(v).trim().toLowerCase());
  } else if (typeof value === 'string') {
    items = value.split(',').map((v) => v.trim().toLowerCase());
  }
  return [...new Set(items.filter((t) => t !== ''))];
}

function parseRequirements(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v).trim())
      .filter((v) => v !== '')
      .join('; ');
  }
  return asTrimmedString(value);
}

function parseStatus(value: unknown): OpportunityStatus {
  const text = asTrimmedString(value).toLowerCase();
  return STATUSES.includes(text as OpportunityStatus) ? (text as OpportunityStatus) : 'open';
}

/**
 * Converts raw source data into the standard Opportunity shape.
 * Throws only when the item has no usable title; everything else
 * falls back to a documented default (see worklog Sprint 1 entry).
 */
export function normalizeOpportunity(
  raw: RawOpportunityInput,
  options: NormalizeOptions = {},
): NormalizedOpportunity {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Opportunity must be an object');
  }
  const title = asTrimmedString(raw.title);
  if (title === '') {
    throw new Error('Opportunity title is required');
  }

  const now = (options.now ?? (() => new Date().toISOString()))();
  const source =
    asTrimmedString(options.source) || asTrimmedString(raw.source).toLowerCase() || 'manual';

  return {
    title,
    description: asTrimmedString(raw.description),
    category: parseCategory(raw.category),
    reward: nonNegative(pick(raw, 'reward', 'reward_value', 'rewardValue')),
    rewardType: asTrimmedString(raw.rewardType ?? raw.reward_type).toLowerCase() || 'cash',
    estimatedMinutes: nonNegative(
      pick(raw, 'estimatedMinutes', 'estimated_minutes', 'estimatedTime', 'estimated_time'),
    ),
    difficulty: clampScoreComponent(raw.difficulty),
    risk: clampScoreComponent(raw.risk),
    country: asTrimmedString(raw.country).toUpperCase(),
    requirements: parseRequirements(raw.requirements),
    expiration: parseExpiration(pick(raw, 'expiration', 'expiration_date', 'expirationDate')),
    url: normalizeUrl(raw.url),
    source,
    tags: parseTags(raw.tags),
    score: null,
    status: parseStatus(raw.status),
    createdAt: now,
    updatedAt: now,
  };
}

export interface DedupKeys {
  urlKey: string;
  sourceKey: string;
  titleKey: string;
}

/** Dedup identity keys: canonical URL primary, (source, title) fallback when URL-less. */
export function computeDedupKeys(opportunity: {
  url: string;
  source: string;
  title: string;
}): DedupKeys {
  return {
    urlKey: opportunity.url.trim().toLowerCase(),
    sourceKey: opportunity.source.trim().toLowerCase(),
    titleKey: opportunity.title.trim().toLowerCase().replace(/\s+/g, ' '),
  };
}
