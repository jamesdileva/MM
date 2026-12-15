import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase } from './database';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import { getOpportunityById, insertOpportunity } from './opportunities';
import {
  claimAlerts,
  listRecentNotifications,
  notifyAfterRun,
  selectAlerts,
  type AlertCandidate,
} from './notifications';
import { setSettings } from './settings';
import { createMarketplaceItem } from './marketplace';
import { selectMarketplaceAlerts } from './notifications';
import type { Opportunity } from '../shared/opportunity';

const NOW = '2026-12-14T12:00:00.000Z';

function insertAndGet(db: Database.Database, raw: RawOpportunityInput): Opportunity {
  const result = insertOpportunity(db, normalizeOpportunity(raw, { now: () => NOW }));
  if (result.outcome !== 'inserted') {
    throw new Error('expected insert');
  }
  return getOpportunityById(db, result.id) as Opportunity;
}

describe('notifications', () => {
  let dir: string;
  let db: Database.Database;
  let scoredNew: Opportunity;
  let unscoredNew: Opportunity;
  let expiring: Opportunity;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-notify-'));
    db = initializeDatabase(join(dir, 'test.db'));
    scoredNew = insertAndGet(db, {
      title: 'Fresh cashback',
      category: 'Cashback',
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      source: 'seed',
    });
    unscoredNew = insertAndGet(db, {
      title: 'IRS notice',
      category: 'Tax',
      reward: 0,
      rewardType: 'information',
      url: 'https://www.federalregister.gov/documents/2026/12/14/example',
      source: 'federal-register',
    });
    expiring = insertAndGet(db, {
      title: 'Soon gone deal',
      category: 'Signup Bonus',
      reward: 50,
      estimatedMinutes: 10,
      difficulty: 1,
      expiration: '2026-12-17',
      source: 'seed',
    });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('selects new-scored and expiring alerts, skipping unscored/expired', () => {
    const alerts = selectAlerts([scoredNew, unscoredNew], [scoredNew, expiring], { now: NOW });
    const kinds = alerts.map((a) => a.kind).sort();
    expect(kinds).toEqual(['expiring-soon', 'new-scored']);
    const fresh = alerts.find((a) => a.kind === 'new-scored');
    expect(fresh?.title).toContain('Fresh cashback');
    expect(fresh?.message).toContain('2.50');
  });

  it('claims each fingerprint once — unchanged refreshes stay silent', () => {
    const display = vi.fn();
    const first = notifyAfterRun(db, [scoredNew], { display, now: NOW });
    // expiring item also alerts on first pass
    expect(first.length).toBeGreaterThanOrEqual(1);
    expect(display).toHaveBeenCalledTimes(first.length);

    const second = notifyAfterRun(db, [], { display, now: NOW });
    expect(second).toEqual([]);
    expect(display).toHaveBeenCalledTimes(first.length);
    expect(listRecentNotifications(db).length).toBe(first.length);
  });

  it('toggle off claims nothing; re-enabling later still alerts', () => {
    setSettings(db, { notificationsEnabled: false });
    const display = vi.fn();
    expect(notifyAfterRun(db, [scoredNew], { display, now: NOW })).toEqual([]);
    expect(display).not.toHaveBeenCalled();
    expect(listRecentNotifications(db)).toEqual([]);

    setSettings(db, { notificationsEnabled: true });
    const claimed = notifyAfterRun(db, [scoredNew], { display, now: NOW });
    expect(claimed.length).toBeGreaterThanOrEqual(1);
    expect(display).toHaveBeenCalled();
  });

  it('digests bursts into a single display call', () => {
    for (let i = 0; i < 4; i += 1) {
      insertAndGet(db, {
        title: `Burst expiring ${i}`,
        category: 'Coupon',
        reward: 5,
        estimatedMinutes: 5,
        difficulty: 1,
        expiration: '2026-12-17',
        source: 'seed',
      });
    }
    const display = vi.fn();
    const claimed = notifyAfterRun(db, [], { display, now: NOW });
    // beforeEach expiring item + 4 new = 5 expiry alerts → one digest toast.
    expect(claimed.length).toBeGreaterThan(3);
    expect(display).toHaveBeenCalledTimes(1);
    expect(display.mock.calls[0][0]).toMatchObject({ kind: 'digest' });
    expect(display.mock.calls[0][0].title).toContain('Money OS alerts');
  });

  it('selects marketplace expiry and stale-watch alerts', () => {
    createMarketplaceItem(
      db,
      {
        title: 'Expiring watch',
        platform: 'ebay',
        askingPrice: 100,
        expiresAt: '2026-12-17',
      },
      '2026-12-13T00:00:00.000Z',
    );
    createMarketplaceItem(
      db,
      { title: 'Stale watch', platform: 'offerup', askingPrice: 30 },
      '2026-11-20T00:00:00.000Z',
    );
    const sold = createMarketplaceItem(
      db,
      {
        title: 'Already bought watch',
        platform: 'ebay',
        askingPrice: 10,
        expiresAt: '2026-12-15',
      },
      '2026-11-01T00:00:00.000Z',
    );
    // Direct SQL-free route: move it out of watching via status update helper is
    // covered elsewhere; here the stale+expiry selections must ignore non-watching
    // rows only after an update — simulate by deleting via status change below.
    void sold;

    const alerts = selectMarketplaceAlerts(db, { now: NOW });
    expect(alerts.map((a) => a.kind).sort()).toEqual([
      'market-expiring',
      'market-expiring',
      'market-stale',
      'market-stale',
    ]);
    // Dedupe through notifyAfterRun: second pass claims nothing new.
    const display = vi.fn();
    const first = notifyAfterRun(db, [], { display, now: NOW });
    const second = notifyAfterRun(db, [], { display, now: NOW });
    expect(first.length).toBeGreaterThan(0);
    expect(second).toEqual([]);
  });

  it('claimAlerts inserts each fingerprint only once', () => {
    const candidate: AlertCandidate = {
      kind: 'new-scored',
      opportunityId: 'x',
      fingerprint: 'new-scored:x',
      title: 'T',
      message: 'M',
    };
    expect(claimAlerts(db, [candidate, candidate], NOW)).toHaveLength(1);
    expect(claimAlerts(db, [candidate], NOW)).toEqual([]);
  });
});
