import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PLATFORM_FEES,
  computeFlip,
} from '../shared/marketplace';
import { initializeDatabase } from './database';
import {
  createMarketplaceItem,
  deleteMarketplaceItem,
  getMarketplaceItem,
  listMarketplaceItems,
  updateMarketplacePrices,
  updateMarketplaceStatus,
} from './marketplace';

const NOW = '2026-12-14T12:00:00.000Z';

describe('computeFlip', () => {
  it('applies eBay-style percent + fixed fees and breakeven', () => {
    const estimate = computeFlip({
      askingPrice: 100,
      marketPrice: 200,
      buyShipping: 10,
      sellShipping: 5,
      feePercent: 13.6,
      fixedFee: 0.4,
    });
    expect(estimate.platformFee).toBeCloseTo(27.6);
    expect(estimate.netProfit).toBeCloseTo(57.4);
    expect(estimate.marginOnCost).toBeCloseTo(57.4 / 115);
    expect(estimate.breakevenMarketPrice).toBeCloseTo((115 + 0.4) / 0.864);
  });

  it('honors minimum fees (Facebook shipped)', () => {
    const estimate = computeFlip({
      askingPrice: 3,
      marketPrice: 5,
      feePercent: 10,
      minFee: 0.8,
    });
    expect(estimate.platformFee).toBe(0.8);
  });

  it('zero-fee local platforms keep the full margin', () => {
    const estimate = computeFlip({ askingPrice: 40, marketPrice: 60, feePercent: 0 });
    expect(estimate.netProfit).toBe(20);
    expect(estimate.breakevenMarketPrice).toBe(40);
  });

  it('rejects negative and out-of-range inputs', () => {
    expect(() => computeFlip({ askingPrice: -1, marketPrice: 10, feePercent: 10 })).toThrow(
      RangeError,
    );
    expect(() => computeFlip({ askingPrice: 1, marketPrice: 10, feePercent: 101 })).toThrow(
      RangeError,
    );
  });

  it('ships researched eBay defaults', () => {
    expect(PLATFORM_FEES.ebay).toMatchObject({ feePercent: 13.6, fixedFee: 0.4 });
    expect(PLATFORM_FEES['facebook-shipped']).toMatchObject({ feePercent: 10, minFee: 0.8 });
    expect(PLATFORM_FEES.offerup.feePercent).toBe(0);
    expect(PLATFORM_FEES.mercari.feePercent).toBe(10);
  });
});

describe('marketplace service', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-market-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates with platform fee defaults and round-trips', () => {
    const item = createMarketplaceItem(
      db,
      {
        title: 'Retro console',
        platform: 'ebay',
        url: 'https://www.ebay.com/itm/example',
        askingPrice: 100,
        marketPrice: 200,
        buyShipping: 10,
      },
      NOW,
    );
    expect(item).toMatchObject({ feePercent: 13.6, fixedFee: 0.4, status: 'watching' });
    expect(getMarketplaceItem(db, item.id)?.title).toBe('Retro console');
  });

  it('updates prices/status and deletes', () => {
    const item = createMarketplaceItem(
      db,
      { title: 'Lens', platform: 'facebook-local', askingPrice: 50 },
      NOW,
    );
    expect(item.feePercent).toBe(0);

    const updated = updateMarketplacePrices(
      db,
      item.id,
      { askingPrice: 45, marketPrice: 90 },
      '2026-12-14T13:00:00.000Z',
    );
    expect(updated).toMatchObject({ askingPrice: 45, marketPrice: 90 });

    expect(updateMarketplaceStatus(db, item.id, 'bought')?.status).toBe('bought');
    expect(listMarketplaceItems(db, { status: 'watching' })).toEqual([]);
    expect(listMarketplaceItems(db)).toHaveLength(1);

    expect(deleteMarketplaceItem(db, item.id)).toBe(true);
    expect(deleteMarketplaceItem(db, item.id)).toBe(false);
    expect(listMarketplaceItems(db)).toEqual([]);
  });

  it('validates inputs', () => {
    expect(() =>
      createMarketplaceItem(db, { title: ' ', platform: 'ebay', askingPrice: 1 }),
    ).toThrow(/title is required/);
    expect(() =>
      createMarketplaceItem(db, { title: 'X', platform: 'ebay', askingPrice: -5 }),
    ).toThrow(RangeError);
    expect(() =>
      createMarketplaceItem(
        db,
        { title: 'X', platform: 'nope' as never, askingPrice: 1 },
      ),
    ).toThrow(/Invalid platform/);
  });
});
