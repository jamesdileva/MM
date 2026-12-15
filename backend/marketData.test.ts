import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { PoliteHttpClient, type FetchLike } from './scrapers/http';
import {
  addMarketWatch,
  listMarketWatchesWithLatest,
  parseCoinbaseRates,
  parseFredCsv,
  parseTreasuryYieldCsv,
  refreshMarketData,
  removeMarketWatch,
  seedDefaultWatches,
} from './marketData';

const TREASURY_CSV = [
  'Date,1 Mo,3 Mo,6 Mo,1 Yr,10 Yr,30 Yr',
  '12/11/2026,3.55,3.65,3.75,3.90,4.18,4.85',
  '12/10/2026,3.54,3.64,3.74,3.89,4.17,4.84',
].join('\n');

describe('market parsers', () => {
  it('parses Treasury yield CSV latest row into tenor snapshots', () => {
    const snaps = parseTreasuryYieldCsv(TREASURY_CSV);
    const tenYear = snaps.find((s) => s.symbol === 'UST10Y');
    expect(tenYear).toMatchObject({ value: 4.18, unit: 'percent', observedAt: '2026-12-11' });
    expect(snaps.length).toBeGreaterThanOrEqual(5);
  });

  it('inverts Coinbase rates into USD prices for requested symbols only', () => {
    const payload = {
      data: { currency: 'USD', rates: { BTC: '0.00002', ETH: '0.0005', USD: '1' } },
    };
    const snaps = parseCoinbaseRates(payload, ['BTC', 'ETH', 'DOGE']);
    expect(snaps).toHaveLength(2);
    expect(snaps.find((s) => s.symbol === 'BTC')?.value).toBeCloseTo(50000);
    expect(snaps.find((s) => s.symbol === 'ETH')?.value).toBeCloseTo(2000);
  });

  it('parses FRED CSV taking the last valid row', () => {
    const csv = 'DATE,DGS10\n2026-12-10,4.10\n2026-12-11,4.18\n2026-12-12,\n';
    expect(parseFredCsv(csv, 'dgs10')[0]).toMatchObject({
      symbol: 'DGS10',
      value: 4.18,
      observedAt: '2026-12-11',
    });
  });
});

describe('market watchlist service', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-marketdata-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('seeds defaults once and dedupes symbol+kind', () => {
    expect(seedDefaultWatches(db)).toBe(2);
    expect(seedDefaultWatches(db)).toBe(0);
    const again = addMarketWatch(db, { symbol: 'btc', kind: 'crypto' });
    const watches = listMarketWatchesWithLatest(db);
    expect(watches).toHaveLength(2);
    expect(again.symbol).toBe('BTC');
  });

  it('refresh records snapshots through faked fetches per source family', async () => {
    seedDefaultWatches(db);
    addMarketWatch(db, { symbol: 'DGS10', kind: 'series', label: 'FRED 10Y' });
    addMarketWatch(db, { symbol: 'AAPL', kind: 'stock' });

    const fetchFn: FetchLike = async (url) => {
      const body = url.includes('treasury')
        ? TREASURY_CSV
        : url.includes('coinbase')
          ? JSON.stringify({ data: { rates: { BTC: '0.00002' } } })
          : 'DATE,DGS10\n2026-12-11,4.18';
      return { status: 200, headers: { get: () => null }, text: async () => body };
    };
    const http = new PoliteHttpClient({ fetchFn, minIntervalMs: 0 });
    const result = await refreshMarketData(db, http);

    expect(result.recorded).toBeGreaterThanOrEqual(3);
    expect(result.errors.some((e) => e.includes('AAPL'))).toBe(true);

    const watches = listMarketWatchesWithLatest(db);
    const btc = watches.find((w) => w.symbol === 'BTC');
    expect(btc?.latestValue).toBeCloseTo(50000);
    const ust = watches.find((w) => w.symbol === 'UST10Y');
    expect(ust?.latestValue).toBe(4.18);

    expect(removeMarketWatch(db, btc?.id ?? '')).toBe(true);
    expect(listMarketWatchesWithLatest(db).find((w) => w.symbol === 'BTC')).toBeUndefined();
  });

  it('validates symbols and kinds', () => {
    expect(() => addMarketWatch(db, { symbol: 'bad symbol!', kind: 'stock' })).toThrow(
      /Invalid market symbol/,
    );
    expect(() => addMarketWatch(db, { symbol: 'BTC', kind: 'bond' as never })).toThrow(
      /Invalid market watch kind/,
    );
  });
});
