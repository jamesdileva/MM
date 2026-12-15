import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase } from './database';
import { addMarketWatch, recordSnapshots } from './marketData';
import { notifyAfterRun } from './notifications';
import {
  addDividendEvent,
  addPaperPosition,
  listDividendEvents,
  listPositions,
  removePaperPosition,
  selectDividendAlerts,
} from './portfolio';

const NOW = '2026-12-14T12:00:00.000Z';

describe('paper portfolio + dividends', () => {
  let dir: string;
  let db: Database.Database;
  let btcId: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-portfolio-'));
    db = initializeDatabase(join(dir, 'test.db'));
    btcId = addMarketWatch(db, { symbol: 'BTC', kind: 'crypto' }).id;
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('accumulates weighted-average cost and values from snapshots', () => {
    addPaperPosition(db, { watchId: btcId, quantity: 2, avgCost: 40000 });
    const merged = addPaperPosition(db, { watchId: btcId, quantity: 1, avgCost: 70000 });
    expect(merged.quantity).toBe(3);
    expect(merged.avgCost).toBeCloseTo(50000);

    recordSnapshots(db, [
      {
        symbol: 'BTC',
        kind: 'crypto',
        value: 60000,
        unit: 'USD',
        observedAt: '2026-12-14',
        source: 'coinbase-rates',
      },
    ]);
    const [position] = listPositions(db);
    expect(position.currentValue).toBe(180000);
    expect(position.costBasis).toBe(150000);
    expect(position.gainLoss).toBe(30000);
    expect(position.gainPct).toBeCloseTo(0.2);
    expect(position.allocationPct).toBe(1);
  });

  it('unpriced positions show cost only', () => {
    addPaperPosition(db, { watchId: btcId, quantity: 1, avgCost: 100 });
    const [position] = listPositions(db);
    expect(position.currentValue).toBeNull();
    expect(position.gainLoss).toBeNull();
    expect(position.allocationPct).toBeNull();
  });

  it('dividend alerts fire once within 7d of ex-date with payout estimate', () => {
    addPaperPosition(db, { watchId: btcId, quantity: 10, avgCost: 1 });
    addDividendEvent(db, {
      symbol: 'BTC',
      exDate: '2026-12-17',
      payDate: '2026-12-20',
      amountPerShare: 2.5,
    });
    addDividendEvent(db, {
      symbol: 'BTC',
      exDate: '2027-02-01',
      payDate: '2027-02-05',
      amountPerShare: 1,
    });

    const alerts = selectDividendAlerts(db, { now: NOW });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain('est. payout $25.00');

    const display = vi.fn();
    notifyAfterRun(db, [], { display, now: NOW });
    const afterFirst = display.mock.calls.length;
    notifyAfterRun(db, [], { display, now: NOW });
    expect(display.mock.calls.length).toBe(afterFirst);
  });

  it('validates inputs and lists dividends ascending', () => {
    expect(() =>
      addPaperPosition(db, { watchId: 'missing', quantity: 1, avgCost: 1 }),
    ).toThrow(/not found/);
    expect(() =>
      addDividendEvent(db, {
        symbol: 'BTC',
        exDate: '2026-12-20',
        payDate: '2026-12-19',
        amountPerShare: 1,
      }),
    ).toThrow(/payDate/);
    addDividendEvent(db, {
      symbol: 'ETH',
      exDate: '2026-12-20',
      payDate: '2027-01-01',
      amountPerShare: 0.5,
    });
    expect(listDividendEvents(db)).toHaveLength(1);
    const [position] = [addPaperPosition(db, { watchId: btcId, quantity: 1, avgCost: 1 })];
    expect(removePaperPosition(db, position.id)).toBe(true);
  });
});
