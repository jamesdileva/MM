import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { matchCompsToMarketplace, medianPrice, parseCsv, parseSoldCompsCsv } from './comps';
import { initializeDatabase } from './database';
import { createMarketplaceItem, getMarketplaceItem } from './marketplace';

describe('CSV + sold comps', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-comps-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('parses quoted fields with commas and escaped quotes', () => {
    const rows = parseCsv('a,"b, c","say ""hi"""\r\n1,2,3');
    expect(rows).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });

  it('detects header aliases and strips currency symbols', () => {
    const { comps, skipped } = parseSoldCompsCsv(
      [
        'Item Title,Sold Price,Date Sold,URL',
        '"Retro Console, Black",$120.00,2026-12-01,https://example.com/a',
        'Retro Console White,90,2026-12-02,',
        ',50,2026-12-03,',
        'Bad Price,free,2026-12-04,',
      ].join('\n'),
    );
    expect(comps).toHaveLength(2);
    expect(comps[0]).toMatchObject({ title: 'Retro Console, Black', price: 120 });
    expect(skipped).toBe(2);
  });

  it('falls back to positional columns without a header', () => {
    const { comps } = parseSoldCompsCsv('Some Game,25,2026-12-01,https://example.com/g');
    expect(comps[0]).toMatchObject({ title: 'Some Game', price: 25, soldAt: '2026-12-01' });
  });

  it('median handles odd and even counts', () => {
    expect(medianPrice([10, 30, 20])).toBe(20);
    expect(medianPrice([10, 20])).toBe(15);
    expect(medianPrice([])).toBeNull();
  });

  it('sets market price from ≥2 similar comps; single/unrelated comps do not match', () => {
    const watch = createMarketplaceItem(db, {
      title: 'Retro console bundle',
      platform: 'ebay',
      askingPrice: 100,
      marketPrice: 150,
    });
    const lonely = createMarketplaceItem(db, {
      title: 'Obscure mechanical keyboard',
      platform: 'offerup',
      askingPrice: 40,
    });

    const result = matchCompsToMarketplace(
      db,
      [
        { title: 'Retro console bundle black', price: 200, soldAt: null, url: null },
        { title: 'Retro console bundle tested', price: 220, soldAt: null, url: null },
        { title: 'Retro console bundle parts', price: 180, soldAt: null, url: null },
        { title: 'Mechanical keyboard single', price: 60, soldAt: null, url: null },
      ],
      0,
    );

    expect(result.matched).toEqual([
      expect.objectContaining({ itemId: watch.id, medianPrice: 200, compCount: 3 }),
    ]);
    expect(result.unmatched).toBe(1);
    expect(getMarketplaceItem(db, watch.id)?.marketPrice).toBe(200);
    expect(getMarketplaceItem(db, lonely.id)?.marketPrice).toBeNull();
  });
});
