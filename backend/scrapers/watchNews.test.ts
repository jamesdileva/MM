import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from '../database';
import { addMarketWatch } from '../marketData';
import { countOpportunities } from '../opportunities';
import { PoliteHttpClient, type FetchLike } from './http';
import { parseRobotsTxt } from './robots';
import { filterItemsByWatches, createWatchlistFilteredRssScraper } from './watchNews';

const NOW = '2026-12-14T12:00:00.000Z';

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Bitcoin ETF inflows hit record</title><link>https://example.com/btc</link><description>Bitcoin funds drew demand.</description></item>
<item><title>Treasury yields steady</title><link>https://example.com/yield</link><description>The 10-year Treasury yield held.</description></item>
<item><title>Local sports recap</title><link>https://example.com/sports</link><description>Scores from last night.</description></item>
</channel></rss>`;

describe('watchlist-filtered news', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-watchnews-'));
    db = initializeDatabase(join(dir, 'test.db'));
    addMarketWatch(db, { symbol: 'BTC', kind: 'crypto' });
    addMarketWatch(db, { symbol: 'UST10Y', kind: 'series' });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps only symbol/synonym matches and annotates tags', () => {
    const watches = [
      { id: '1', symbol: 'BTC', kind: 'crypto' as const, label: '', createdAt: NOW },
      { id: '2', symbol: 'UST10Y', kind: 'series' as const, label: '', createdAt: NOW },
    ];
    const items = [
      { title: 'Bitcoin ETF inflows hit record', description: 'Funds drew demand.' },
      { title: 'btcoin typo token should not match', description: 'Nothing.' },
      { title: 'Treasury yields steady', description: 'The 10-year yield held.' },
      { title: 'Local sports recap', description: 'Scores.' },
    ];
    const kept = filterItemsByWatches(items, watches);
    expect(kept.map((i) => i.title)).toEqual([
      'Bitcoin ETF inflows hit record',
      'Treasury yields steady',
    ]);
    expect(kept[0].tags).toContain('watchlist');
    expect(kept[0].tags).toContain('btc');
    expect(kept[0].category).toBe('Investment');
  });

  it('scraper inserts only matched items and is idempotent', async () => {
    const fetchFn: FetchLike = async () => ({
      status: 200,
      headers: { get: () => null },
      text: async () => RSS,
    });
    const scraper = createWatchlistFilteredRssScraper(() => db, {
      http: new PoliteHttpClient({ fetchFn, minIntervalMs: 0 }),
      getRobotPolicy: async () => parseRobotsTxt('User-agent: *\n'),
      id: 'coindesk-news',
      name: 'CoinDesk news',
      feedUrls: ['https://www.coindesk.com/arc/outboundfeeds/rss/'],
      tags: ['coindesk', 'news'],
      minIntervalFloorMs: 0,
    });

    const first = await scraper.run(db, { now: () => NOW });
    expect(first).toMatchObject({ fetched: 2, inserted: 2, error: null });
    expect(countOpportunities(db)).toBe(2);

    const second = await scraper.run(db, { now: () => NOW });
    expect(second.inserted).toBe(0);
    expect(second.duplicates).toBe(2);
  });
});
