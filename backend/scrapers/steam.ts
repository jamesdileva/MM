import type { RawOpportunityInput } from '../normalize';
import {
  createCuratedPageScraper,
  type CuratedPageScraperOptions,
} from './curatedPage';

export const STEAM_FEATURED_URL =
  'https://store.steampowered.com/api/featuredcategories/';
export const STEAM_SPECIAL_LIMIT = 10;

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * Parses Steam's anonymous featured-categories JSON (verified live
 * 2026-12-14): `specials.items[]` carry name, cent prices, discount
 * percent, and a discount_expiration epoch. Reward = customer savings.
 */
export function parseSteamSpecials(
  payload: unknown,
  limit = STEAM_SPECIAL_LIMIT,
): RawOpportunityInput[] {
  const root = asRecord(payload);
  const specials = root ? asRecord(root.specials) : null;
  if (!root || !specials || !Array.isArray(specials.items)) {
    throw new Error('Unexpected Steam payload: missing specials.items[]');
  }

  const items: RawOpportunityInput[] = [];
  for (const entry of specials.items) {
    if (items.length >= limit) {
      break;
    }
    const item = asRecord(entry);
    if (!item) {
      continue;
    }
    const id = item.id;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if ((typeof id !== 'number' && typeof id !== 'string') || name === '') {
      continue;
    }
    const originalCents = asNumber(item.original_price);
    const finalCents = asNumber(item.final_price);
    const savings = originalCents > finalCents ? (originalCents - finalCents) / 100 : 0;
    const discountPercent = asNumber(item.discount_percent);
    const expirationEpoch = asNumber(item.discount_expiration);
    const priceText =
      originalCents > 0
        ? `${formatDollars(originalCents)} → ${formatDollars(finalCents)}`
        : 'Free';

    items.push({
      title: name,
      description: `Steam special: ${discountPercent}% off · ${priceText}`,
      category: 'Software',
      reward: savings,
      rewardType: savings > 0 ? 'cash' : 'information',
      expiration:
        expirationEpoch > 0 ? new Date(expirationEpoch * 1000).toISOString() : null,
      url: `https://store.steampowered.com/app/${id}/`,
      tags: ['steam', 'specials'],
    });
  }
  return items;
}

export function createSteamSpecialsScraper(
  options: Omit<CuratedPageScraperOptions, 'pages' | 'parsePage'>,
) {
  return createCuratedPageScraper({
    ...options,
    id: options.id ?? 'steam-specials',
    pages: [
      {
        title: 'Steam specials',
        url: STEAM_FEATURED_URL,
        category: 'Software',
        tags: ['steam', 'specials'],
      },
    ],
    parsePage: (html, page) => parseSteamSpecials(JSON.parse(html), STEAM_SPECIAL_LIMIT)
      .map((item) => ({ ...item, category: page.category, tags: page.tags })),
  });
}
