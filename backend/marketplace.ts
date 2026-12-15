import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  PLATFORM_FEES,
  type MarketplaceItem,
  type MarketplacePlatform,
  type MarketplaceStatus,
} from '../shared/marketplace';

const PLATFORMS = Object.keys(PLATFORM_FEES) as MarketplacePlatform[];
const STATUSES: MarketplaceStatus[] = ['watching', 'bought', 'passed', 'sold'];

interface MarketplaceRow {
  id: string;
  title: string;
  platform: MarketplacePlatform;
  url: string;
  asking_price: number;
  market_price: number | null;
  buy_shipping: number;
  sell_shipping: number;
  fee_percent: number;
  fixed_fee: number;
  other_costs: number;
  expires_at: string | null;
  status: MarketplaceStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

function rowToItem(row: MarketplaceRow): MarketplaceItem {
  return {
    id: row.id,
    title: row.title,
    platform: row.platform,
    url: row.url,
    askingPrice: row.asking_price,
    marketPrice: row.market_price,
    buyShipping: row.buy_shipping,
    sellShipping: row.sell_shipping,
    feePercent: row.fee_percent,
    fixedFee: row.fixed_fee,
    otherCosts: row.other_costs,
    expiresAt: row.expires_at,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function assertMoney(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid ${name}: ${String(value)}`);
  }
}

export interface CreateMarketplaceItemInput {
  title: string;
  platform: MarketplacePlatform;
  url?: string;
  askingPrice: number;
  marketPrice?: number | null;
  buyShipping?: number;
  sellShipping?: number;
  feePercent?: number;
  fixedFee?: number;
  otherCosts?: number;
  expiresAt?: string | null;
  notes?: string;
}

export function createMarketplaceItem(
  db: Database.Database,
  input: CreateMarketplaceItemInput,
  now: string = new Date().toISOString(),
): MarketplaceItem {
  const title = input.title.trim();
  if (title === '') {
    throw new Error('Marketplace item title is required');
  }
  if (!PLATFORMS.includes(input.platform)) {
    throw new Error(`Invalid platform: ${String(input.platform)}`);
  }
  assertMoney('askingPrice', input.askingPrice);
  if (input.marketPrice !== undefined && input.marketPrice !== null) {
    assertMoney('marketPrice', input.marketPrice);
  }
  const buyShipping = input.buyShipping ?? 0;
  const sellShipping = input.sellShipping ?? 0;
  const otherCosts = input.otherCosts ?? 0;
  assertMoney('buyShipping', buyShipping);
  assertMoney('sellShipping', sellShipping);
  assertMoney('otherCosts', otherCosts);

  const schedule = PLATFORM_FEES[input.platform];
  const feePercent = input.feePercent ?? schedule.feePercent;
  const fixedFee = input.fixedFee ?? schedule.fixedFee;
  if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
    throw new RangeError(`Invalid feePercent: ${String(feePercent)}`);
  }
  assertMoney('fixedFee', fixedFee);

  const id = randomUUID();
  db.prepare(
    `INSERT INTO marketplace_items
       (id, title, platform, url, asking_price, market_price, buy_shipping,
        sell_shipping, fee_percent, fixed_fee, other_costs, expires_at, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'watching', ?, ?, ?)`,
  ).run(
    id,
    title,
    input.platform,
    (input.url ?? '').trim(),
    input.askingPrice,
    input.marketPrice ?? null,
    buyShipping,
    sellShipping,
    feePercent,
    fixedFee,
    otherCosts,
    input.expiresAt ?? null,
    input.notes ?? '',
    now,
    now,
  );
  return getMarketplaceItem(db, id) as MarketplaceItem;
}

export function getMarketplaceItem(
  db: Database.Database,
  id: string,
): MarketplaceItem | undefined {
  const row = db.prepare('SELECT * FROM marketplace_items WHERE id = ?').get(id) as
    | MarketplaceRow
    | undefined;
  return row ? rowToItem(row) : undefined;
}

export function listMarketplaceItems(
  db: Database.Database,
  options: { status?: MarketplaceStatus } = {},
): MarketplaceItem[] {
  const rows = (
    options.status
      ? db
          .prepare(
            'SELECT * FROM marketplace_items WHERE status = ? ORDER BY updated_at DESC, rowid DESC',
          )
          .all(options.status)
      : db
          .prepare('SELECT * FROM marketplace_items ORDER BY updated_at DESC, rowid DESC')
          .all()
  ) as MarketplaceRow[];
  return rows.map(rowToItem);
}

export function updateMarketplaceStatus(
  db: Database.Database,
  id: string,
  status: MarketplaceStatus,
  updatedAt: string = new Date().toISOString(),
): MarketplaceItem | undefined {
  if (!STATUSES.includes(status)) {
    throw new Error(`Invalid marketplace status: ${String(status)}`);
  }
  const result = db
    .prepare('UPDATE marketplace_items SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, updatedAt, id);
  return result.changes > 0 ? getMarketplaceItem(db, id) : undefined;
}

export interface UpdateMarketplacePricesInput {
  askingPrice?: number;
  marketPrice?: number | null;
  buyShipping?: number;
  sellShipping?: number;
  feePercent?: number;
  fixedFee?: number;
  otherCosts?: number;
  expiresAt?: string | null;
}

/** Manual price maintenance: the user revisits the listing and records values here. */
export function updateMarketplacePrices(
  db: Database.Database,
  id: string,
  patch: UpdateMarketplacePricesInput,
  updatedAt: string = new Date().toISOString(),
): MarketplaceItem | undefined {
  const current = getMarketplaceItem(db, id);
  if (!current) {
    return undefined;
  }
  const next: MarketplaceItem = { ...current };
  if (patch.askingPrice !== undefined) {
    assertMoney('askingPrice', patch.askingPrice);
    next.askingPrice = patch.askingPrice;
  }
  if (patch.marketPrice !== undefined) {
    if (patch.marketPrice !== null) assertMoney('marketPrice', patch.marketPrice);
    next.marketPrice = patch.marketPrice;
  }
  if (patch.buyShipping !== undefined) {
    assertMoney('buyShipping', patch.buyShipping);
    next.buyShipping = patch.buyShipping;
  }
  if (patch.sellShipping !== undefined) {
    assertMoney('sellShipping', patch.sellShipping);
    next.sellShipping = patch.sellShipping;
  }
  if (patch.feePercent !== undefined) {
    if (!Number.isFinite(patch.feePercent) || patch.feePercent < 0 || patch.feePercent > 100) {
      throw new RangeError(`Invalid feePercent: ${String(patch.feePercent)}`);
    }
    next.feePercent = patch.feePercent;
  }
  if (patch.fixedFee !== undefined) {
    assertMoney('fixedFee', patch.fixedFee);
    next.fixedFee = patch.fixedFee;
  }
  if (patch.otherCosts !== undefined) {
    assertMoney('otherCosts', patch.otherCosts);
    next.otherCosts = patch.otherCosts;
  }
  if (patch.expiresAt !== undefined) {
    next.expiresAt = patch.expiresAt;
  }

  db.prepare(
    `UPDATE marketplace_items SET asking_price = ?, market_price = ?, buy_shipping = ?,
       sell_shipping = ?, fee_percent = ?, fixed_fee = ?, other_costs = ?, expires_at = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    next.askingPrice,
    next.marketPrice,
    next.buyShipping,
    next.sellShipping,
    next.feePercent,
    next.fixedFee,
    next.otherCosts,
    next.expiresAt,
    updatedAt,
    id,
  );
  return getMarketplaceItem(db, id);
}

export function deleteMarketplaceItem(db: Database.Database, id: string): boolean {
  const result = db.prepare('DELETE FROM marketplace_items WHERE id = ?').run(id);
  return result.changes > 0;
}
