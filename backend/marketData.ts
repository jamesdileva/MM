import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  MarketSnapshot,
  MarketWatch,
  MarketWatchKind,
  MarketWatchWithLatest,
} from '../shared/market';
import { parseCsv } from './comps';
import { PoliteHttpClient } from './scrapers/http';

export const TREASURY_YIELD_CSV_URL =
  'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&_format=csv';
export const COINBASE_RATES_URL = 'https://api.coinbase.com/v2/exchange-rates?currency=USD';

export function fredCsvUrl(seriesId: string): string {
  return `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`;
}

export interface RawSnapshot {
  symbol: string;
  kind: MarketWatchKind;
  value: number;
  unit: string;
  observedAt: string;
  source: string;
}

const TENOR_SYMBOLS: Record<string, string> = {
  '1 Mo': 'UST1M',
  '2 Mo': 'UST2M',
  '3 Mo': 'UST3M',
  '6 Mo': 'UST6M',
  '1 Yr': 'UST1Y',
  '2 Yr': 'UST2Y',
  '3 Yr': 'UST3Y',
  '5 Yr': 'UST5Y',
  '7 Yr': 'UST7Y',
  '10 Yr': 'UST10Y',
  '20 Yr': 'UST20Y',
  '30 Yr': 'UST30Y',
};

function parseUsDate(cell: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cell.trim());
  if (!match) {
    return null;
  }
  const [, month, day, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Treasury CSV: first data row is the latest business day (verified live). */
export function parseTreasuryYieldCsv(text: string): RawSnapshot[] {
  const rows = parseCsv(text).filter((row) => row.some((c) => c.trim() !== ''));
  if (rows.length < 2) {
    return [];
  }
  const header = rows[0].map((c) => c.trim());
  const dateIdx = header.findIndex((c) => c.toLowerCase() === 'date');
  if (dateIdx < 0) {
    return [];
  }
  const observedAt = parseUsDate(rows[1][dateIdx] ?? '');
  if (!observedAt) {
    return [];
  }
  const snapshots: RawSnapshot[] = [];
  header.forEach((tenor, idx) => {
    const symbol = TENOR_SYMBOLS[tenor];
    if (!symbol) {
      return;
    }
    const value = Number((rows[1][idx] ?? '').trim());
    if (Number.isFinite(value)) {
      snapshots.push({
        symbol,
        kind: 'series',
        value,
        unit: 'percent',
        observedAt,
        source: 'treasury-yield-csv',
      });
    }
  });
  return snapshots;
}

/** Coinbase exchange-rates are units-per-USD; price = 1/rate. */
export function parseCoinbaseRates(
  payload: unknown,
  symbols: string[],
): RawSnapshot[] {
  const root = payload as { data?: { rates?: Record<string, unknown> } } | null;
  const rates = root?.data?.rates;
  if (!rates || typeof rates !== 'object') {
    throw new Error('Unexpected Coinbase payload: missing data.rates');
  }
  const observedAt = new Date().toISOString();
  const snapshots: RawSnapshot[] = [];
  for (const symbol of symbols) {
    const rate = Number(rates[symbol.toUpperCase()]);
    if (Number.isFinite(rate) && rate > 0) {
      snapshots.push({
        symbol: symbol.toUpperCase(),
        kind: 'crypto',
        value: Math.round((1 / rate) * 100) / 100,
        unit: 'USD',
        observedAt,
        source: 'coinbase-rates',
      });
    }
  }
  return snapshots;
}

/** FRED fredgraph CSV: DATE,<series> rows ascending; take the last valid. */
export function parseFredCsv(text: string, seriesId: string): RawSnapshot[] {
  const rows = parseCsv(text).filter((row) => row.some((c) => c.trim() !== ''));
  for (let i = rows.length - 1; i >= 1; i -= 1) {
    const [dateCell, valueCell] = rows[i];
    const trimmedValue = (valueCell ?? '').trim();
    const value = Number(trimmedValue);
    const observedAt = (dateCell ?? '').trim();
    if (
      trimmedValue !== '' &&
      trimmedValue !== '.' &&
      Number.isFinite(value) &&
      /^\d{4}-\d{2}-\d{2}$/.test(observedAt)
    ) {
      return [
        {
          symbol: seriesId.toUpperCase(),
          kind: 'series',
          value,
          unit: 'percent',
          observedAt,
          source: 'fred-csv',
        },
      ];
    }
  }
  return [];
}

export interface FetchMarketSnapshotsResult {
  snapshots: RawSnapshot[];
  errors: string[];
}

/** Fetches only the source families represented in the watchlist. */
export async function fetchMarketSnapshots(
  http: PoliteHttpClient,
  watches: MarketWatch[],
): Promise<FetchMarketSnapshotsResult> {
  const snapshots: RawSnapshot[] = [];
  const errors: string[] = [];

  const seriesWatches = watches.filter((w) => w.kind === 'series');
  const treasurySymbols = seriesWatches.filter((w) => w.symbol.startsWith('UST'));
  if (treasurySymbols.length > 0) {
    try {
      const result = await http.getText(TREASURY_YIELD_CSV_URL);
      const all = parseTreasuryYieldCsv(result.text);
      const wanted = new Set(treasurySymbols.map((w) => w.symbol));
      snapshots.push(...all.filter((s) => wanted.has(s.symbol)));
    } catch (err) {
      errors.push(`treasury: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  for (const watch of seriesWatches.filter((w) => !w.symbol.startsWith('UST'))) {
    try {
      const result = await http.getText(fredCsvUrl(watch.symbol));
      snapshots.push(...parseFredCsv(result.text, watch.symbol));
    } catch (err) {
      errors.push(
        `${watch.symbol}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const cryptoWatches = watches.filter((w) => w.kind === 'crypto');
  if (cryptoWatches.length > 0) {
    try {
      const result = await http.getText(COINBASE_RATES_URL);
      snapshots.push(
        ...parseCoinbaseRates(
          JSON.parse(result.text) as unknown,
          cryptoWatches.map((w) => w.symbol),
        ),
      );
    } catch (err) {
      errors.push(`coinbase: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  for (const watch of watches.filter((w) => w.kind === 'stock')) {
    errors.push(`${watch.symbol}: stock quotes have no official no-key source yet — skipped`);
  }

  return { snapshots, errors };
}

const WATCH_KINDS: MarketWatchKind[] = ['stock', 'crypto', 'series'];

export function addMarketWatch(
  db: Database.Database,
  input: { symbol: string; kind: MarketWatchKind; label?: string },
  createdAt: string = new Date().toISOString(),
): MarketWatch {
  const symbol = input.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^_-]{1,16}$/.test(symbol)) {
    throw new Error(`Invalid market symbol: ${String(input.symbol)}`);
  }
  if (!WATCH_KINDS.includes(input.kind)) {
    throw new Error(`Invalid market watch kind: ${String(input.kind)}`);
  }
  const existing = db
    .prepare('SELECT * FROM market_watches WHERE symbol = ? AND kind = ?')
    .get(symbol, input.kind) as MarketWatchRow | undefined;
  if (existing) {
    return rowToWatch(existing);
  }
  const id = randomUUID();
  db.prepare('INSERT INTO market_watches (id, symbol, kind, label, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    symbol,
    input.kind,
    (input.label ?? '').trim(),
    createdAt,
  );
  return getMarketWatch(db, id) as MarketWatch;
}

interface MarketWatchRow {
  id: string;
  symbol: string;
  kind: MarketWatchKind;
  label: string;
  created_at: string;
}

function rowToWatch(row: MarketWatchRow): MarketWatch {
  return {
    id: row.id,
    symbol: row.symbol,
    kind: row.kind,
    label: row.label,
    createdAt: row.created_at,
  };
}

export function getMarketWatch(
  db: Database.Database,
  id: string,
): MarketWatch | undefined {
  const row = db.prepare('SELECT * FROM market_watches WHERE id = ?').get(id) as
    | MarketWatchRow
    | undefined;
  return row ? rowToWatch(row) : undefined;
}

export function listMarketWatches(db: Database.Database): MarketWatch[] {
  const rows = db
    .prepare('SELECT * FROM market_watches ORDER BY created_at ASC, rowid ASC')
    .all() as MarketWatchRow[];
  return rows.map(rowToWatch);
}

export function removeMarketWatch(db: Database.Database, id: string): boolean {
  const removeAll = db.transaction(() => {
    db.prepare('DELETE FROM market_snapshots WHERE watch_id = ?').run(id);
    return db.prepare('DELETE FROM market_watches WHERE id = ?').run(id).changes > 0;
  });
  return removeAll();
}

export function recordSnapshots(
  db: Database.Database,
  rawSnapshots: RawSnapshot[],
): number {
  const watches = listMarketWatches(db);
  const byKey = new Map(watches.map((w) => [`${w.kind}:${w.symbol}`, w]));
  const insert = db.prepare(
    `INSERT INTO market_snapshots (watch_id, symbol, kind, value, unit, observed_at, source)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  let recorded = 0;
  const record = db.transaction(() => {
    for (const raw of rawSnapshots) {
      const watch = byKey.get(`${raw.kind}:${raw.symbol.toUpperCase()}`);
      if (!watch) {
        continue;
      }
      insert.run(watch.id, watch.symbol, watch.kind, raw.value, raw.unit, raw.observedAt, raw.source);
      recorded += 1;
    }
  });
  record();
  return recorded;
}

export function listMarketWatchesWithLatest(
  db: Database.Database,
): MarketWatchWithLatest[] {
  const watches = listMarketWatches(db);
  const latestByWatch = new Map<string, MarketSnapshot>();
  const rows = db
    .prepare('SELECT * FROM market_snapshots ORDER BY observed_at DESC, id DESC')
    .all() as {
    id: number;
    watch_id: string;
    symbol: string;
    kind: MarketWatchKind;
    value: number;
    unit: string;
    observed_at: string;
    source: string;
  }[];
  for (const row of rows) {
    if (!latestByWatch.has(row.watch_id)) {
      latestByWatch.set(row.watch_id, {
        id: row.id,
        watchId: row.watch_id,
        symbol: row.symbol,
        kind: row.kind,
        value: row.value,
        unit: row.unit,
        observedAt: row.observed_at,
        source: row.source,
      });
    }
  }
  return watches.map((watch) => {
    const latest = latestByWatch.get(watch.id);
    return {
      ...watch,
      latestValue: latest?.value ?? null,
      latestUnit: latest?.unit ?? null,
      latestObservedAt: latest?.observedAt ?? null,
    };
  });
}

/** Seeds the two default watches on first use (10Y yield + BTC). */
export function seedDefaultWatches(db: Database.Database): number {
  if (listMarketWatches(db).length > 0) {
    return 0;
  }
  addMarketWatch(db, { symbol: 'UST10Y', kind: 'series', label: 'US 10Y Treasury yield' });
  addMarketWatch(db, { symbol: 'BTC', kind: 'crypto', label: 'Bitcoin' });
  return 2;
}

export interface RefreshMarketResult {
  recorded: number;
  errors: string[];
}

export async function refreshMarketData(
  db: Database.Database,
  http: PoliteHttpClient,
): Promise<RefreshMarketResult> {
  const watches = listMarketWatches(db);
  if (watches.length === 0) {
    return { recorded: 0, errors: [] };
  }
  const { snapshots, errors } = await fetchMarketSnapshots(http, watches);
  const recorded = recordSnapshots(db, snapshots);
  return { recorded, errors };
}
