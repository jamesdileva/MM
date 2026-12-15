import type Database from 'better-sqlite3';
import type { MarketWatch } from '../../shared/market';
import type { RawOpportunityInput } from '../normalize';
import { listMarketWatches } from '../marketData';
import {
  createCuratedPageScraper,
  type CuratedPageScraperOptions,
} from './curatedPage';
import { parseRssFeed } from './rss';

const SYMBOL_SYNONYMS: Record<string, string[]> = {
  BTC: ['bitcoin'],
  ETH: ['ethereum'],
  SOL: ['solana'],
};

const SERIES_KEYWORDS = ['treasury', 'yield', 'federal reserve', 'inflation', 'interest rate'];

export function watchKeywords(watch: Pick<MarketWatch, 'symbol' | 'kind'>): string[] {
  const symbol = watch.symbol.toUpperCase();
  const keywords = [symbol.toLowerCase(), ...(SYMBOL_SYNONYMS[symbol] ?? [])];
  if (watch.kind === 'series' && (symbol.startsWith('UST') || symbol.startsWith('DGS'))) {
    keywords.push(...SERIES_KEYWORDS);
  }
  return [...new Set(keywords)];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Keeps only feed items matching a watch (symbol or documented synonym,
 * word-boundary) and annotates matched symbols into tags.
 */
export function filterItemsByWatches(
  items: RawOpportunityInput[],
  watches: MarketWatch[],
): RawOpportunityInput[] {
  if (watches.length === 0) {
    return [];
  }
  const matchers = watches.map((watch) => ({
    symbol: watch.symbol.toUpperCase(),
    patterns: watchKeywords(watch).map(
      (keyword) => new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i'),
    ),
  }));

  const kept: RawOpportunityInput[] = [];
  for (const item of items) {
    const haystack = `${String(item.title ?? '')} ${String(item.description ?? '')}`;
    const matched = matchers
      .filter((m) => m.patterns.some((pattern) => pattern.test(haystack)))
      .map((m) => m.symbol);
    if (matched.length === 0) {
      continue;
    }
    const existingTags = Array.isArray(item.tags)
      ? item.tags.map((t) => String(t).toLowerCase())
      : [];
    kept.push({
      ...item,
      category: 'Investment',
      tags: [...new Set([...existingTags, 'watchlist', ...matched.map((s) => s.toLowerCase())])],
    });
  }
  return kept;
}

export interface WatchNewsScraperOptions
  extends Omit<CuratedPageScraperOptions, 'pages' | 'parsePage'> {
  feedUrls: string[];
  tags?: string[];
}

/** Curated-runner scraper whose parser keeps only watchlist-relevant feed items. */
export function createWatchlistFilteredRssScraper(
  getDb: () => Database.Database | undefined,
  options: WatchNewsScraperOptions,
) {
  const { feedUrls, tags, ...rest } = options;
  return createCuratedPageScraper({
    ...rest,
    pages: feedUrls.map((url) => ({
      title: options.name,
      url,
      category: 'Investment',
      tags,
    })),
    parsePage: (html, page) => {
      const db = getDb();
      if (!db) {
        return [];
      }
      return filterItemsByWatches(
        parseRssFeed(html, { category: 'Investment', tags }),
        listMarketWatches(db),
      ).map((item) => ({ ...item, category: page.category }));
    },
  });
}
