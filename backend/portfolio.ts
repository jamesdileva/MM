import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  DividendEvent,
  MarketWatch,
  PaperPosition,
  PositionView,
} from '../shared/market';
import { getMarketWatch, listMarketWatchesWithLatest } from './marketData';
import type { AlertCandidate } from './notifications';

interface PositionRow {
  id: string;
  watch_id: string;
  quantity: number;
  avg_cost: number;
  created_at: string;
  updated_at: string;
}

interface DividendRow {
  id: string;
  symbol: string;
  ex_date: string;
  pay_date: string;
  amount_per_share: number;
  created_at: string;
}

function validatePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Invalid ${name}: ${String(value)}`);
  }
}

function validateNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid ${name}: ${String(value)}`);
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Adds to a paper position at weighted-average cost (or creates it). */
export function addPaperPosition(
  db: Database.Database,
  input: { watchId: string; quantity: number; avgCost: number },
  now: string = new Date().toISOString(),
): PaperPosition {
  const watch = getMarketWatch(db, input.watchId);
  if (!watch) {
    throw new Error(`Market watch not found: ${input.watchId}`);
  }
  validatePositive('quantity', input.quantity);
  validateNonNegative('avgCost', input.avgCost);

  const existing = db
    .prepare('SELECT * FROM paper_positions WHERE watch_id = ?')
    .get(input.watchId) as PositionRow | undefined;

  if (existing) {
    const totalQty = existing.quantity + input.quantity;
    const avgCost =
      (existing.quantity * existing.avg_cost + input.quantity * input.avgCost) / totalQty;
    db.prepare('UPDATE paper_positions SET quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?').run(
      totalQty,
      round2(avgCost),
      now,
      existing.id,
    );
    return getPaperPosition(db, existing.id, watch) as PaperPosition;
  }

  const id = randomUUID();
  db.prepare(
    'INSERT INTO paper_positions (id, watch_id, quantity, avg_cost, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, input.watchId, input.quantity, input.avgCost, now, now);
  return getPaperPosition(db, id, watch) as PaperPosition;
}

function getPaperPosition(
  db: Database.Database,
  id: string,
  watch?: MarketWatch,
): PaperPosition | undefined {
  const row = db.prepare('SELECT * FROM paper_positions WHERE id = ?').get(id) as
    | PositionRow
    | undefined;
  if (!row) {
    return undefined;
  }
  const resolvedWatch = watch ?? getMarketWatch(db, row.watch_id);
  return {
    id: row.id,
    watchId: row.watch_id,
    symbol: resolvedWatch?.symbol ?? '',
    kind: resolvedWatch?.kind ?? 'stock',
    quantity: row.quantity,
    avgCost: row.avg_cost,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function removePaperPosition(db: Database.Database, id: string): boolean {
  return db.prepare('DELETE FROM paper_positions WHERE id = ?').run(id).changes > 0;
}

/** Positions valued from latest snapshots (unpriced watches show cost only). */
export function listPositions(db: Database.Database): PositionView[] {
  const watches = listMarketWatchesWithLatest(db);
  const byId = new Map(watches.map((w) => [w.id, w]));
  const rows = db
    .prepare('SELECT * FROM paper_positions ORDER BY created_at ASC, rowid ASC')
    .all() as PositionRow[];

  const views = rows.map((row): PositionView => {
    const watch = byId.get(row.watch_id);
    const costBasis = round2(row.quantity * row.avg_cost);
    const currentValue =
      watch?.latestValue === null || watch?.latestValue === undefined
        ? null
        : round2(row.quantity * watch.latestValue);
    const gainLoss = currentValue === null ? null : round2(currentValue - costBasis);
    return {
      id: row.id,
      watchId: row.watch_id,
      symbol: watch?.symbol ?? '',
      kind: watch?.kind ?? 'stock',
      quantity: row.quantity,
      avgCost: row.avg_cost,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      latestValue: watch?.latestValue ?? null,
      currentValue,
      costBasis,
      gainLoss,
      gainPct:
        gainLoss === null || costBasis <= 0 ? null : gainLoss / costBasis,
      allocationPct: null,
    };
  });

  const totalValue = views.reduce((sum, v) => sum + (v.currentValue ?? 0), 0);
  for (const view of views) {
    view.allocationPct =
      view.currentValue !== null && totalValue > 0 ? view.currentValue / totalValue : null;
  }
  return views;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(name: string, value: string): void {
  if (!DATE_RE.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new Error(`Invalid ${name}: ${String(value)}`);
  }
}

export function addDividendEvent(
  db: Database.Database,
  input: { symbol: string; exDate: string; payDate: string; amountPerShare: number },
  createdAt: string = new Date().toISOString(),
): DividendEvent {
  const symbol = input.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^_-]{1,16}$/.test(symbol)) {
    throw new Error(`Invalid dividend symbol: ${String(input.symbol)}`);
  }
  assertDate('exDate', input.exDate);
  assertDate('payDate', input.payDate);
  if (input.payDate < input.exDate) {
    throw new Error('Dividend payDate must be on/after exDate');
  }
  validateNonNegative('amountPerShare', input.amountPerShare);

  const id = randomUUID();
  db.prepare(
    'INSERT INTO dividend_events (id, symbol, ex_date, pay_date, amount_per_share, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, symbol, input.exDate, input.payDate, input.amountPerShare, createdAt);
  return getDividendEvent(db, id) as DividendEvent;
}

function getDividendEvent(db: Database.Database, id: string): DividendEvent | undefined {
  const row = db.prepare('SELECT * FROM dividend_events WHERE id = ?').get(id) as
    | DividendRow
    | undefined;
  return row ? rowToDividend(row) : undefined;
}

function rowToDividend(row: DividendRow): DividendEvent {
  return {
    id: row.id,
    symbol: row.symbol,
    exDate: row.ex_date,
    payDate: row.pay_date,
    amountPerShare: row.amount_per_share,
    createdAt: row.created_at,
  };
}

export function listDividendEvents(
  db: Database.Database,
  options: { upcomingFrom?: string } = {},
): DividendEvent[] {
  const rows = (
    options.upcomingFrom
      ? db
          .prepare('SELECT * FROM dividend_events WHERE ex_date >= ? ORDER BY ex_date ASC')
          .all(options.upcomingFrom)
      : db.prepare('SELECT * FROM dividend_events ORDER BY ex_date ASC').all()
  ) as DividendRow[];
  return rows.map(rowToDividend);
}

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000,
  );
}

/** Pre-ex-date alerts (≤7 days out) with estimated payout when a paper position exists. */
export function selectDividendAlerts(
  db: Database.Database,
  options: { now?: Date | string } = {},
): AlertCandidate[] {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const positions = listPositions(db);
  const bySymbol = new Map(positions.map((p) => [p.symbol.toUpperCase(), p]));
  const alerts: AlertCandidate[] = [];

  for (const event of listDividendEvents(db)) {
    const ex = new Date(event.exDate);
    if (!Number.isFinite(ex.getTime())) {
      continue;
    }
    const days = utcDayNumber(ex) - utcDayNumber(now);
    if (days < 0 || days > 7) {
      continue;
    }
    const position = bySymbol.get(event.symbol.toUpperCase());
    const payout = position ? round2(position.quantity * event.amountPerShare) : null;
    alerts.push({
      kind: 'dividend',
      opportunityId: event.id,
      fingerprint: `dividend:${event.id}:${event.exDate}`,
      title: `Dividend soon: ${event.symbol}`,
      message:
        `Ex-date ${event.exDate} (in ${days}d) · $${event.amountPerShare.toFixed(2)}/share` +
        (payout !== null ? ` · est. payout $${payout.toFixed(2)}` : ''),
    });
  }
  return alerts;
}
