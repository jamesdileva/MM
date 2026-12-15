/** Marketplace watchlist types + profit calculator shared by backend and renderer. */

export type MarketplacePlatform =
  'ebay' | 'facebook-shipped' | 'facebook-local' | 'offerup' | 'mercari' | 'other';

export type MarketplaceStatus = 'watching' | 'bought' | 'passed' | 'sold';

export interface PlatformFeeSchedule {
  label: string;
  feePercent: number;
  fixedFee: number;
  minFee: number;
}

/**
 * Default seller fees verified against official pages 2026-12-15:
 * eBay most categories 13.6% + $0.40/order over $10; Facebook shipped
 * checkout 10% min $0.80, local pickup $0; OfferUp local $0; Mercari 10%.
 * Users can override per item — schedules change.
 */
export const PLATFORM_FEES: Record<MarketplacePlatform, PlatformFeeSchedule> = {
  ebay: { label: 'eBay', feePercent: 13.6, fixedFee: 0.4, minFee: 0 },
  'facebook-shipped': {
    label: 'Facebook Marketplace (shipped)',
    feePercent: 10,
    fixedFee: 0,
    minFee: 0.8,
  },
  'facebook-local': {
    label: 'Facebook Marketplace (local)',
    feePercent: 0,
    fixedFee: 0,
    minFee: 0,
  },
  offerup: { label: 'OfferUp (local)', feePercent: 0, fixedFee: 0, minFee: 0 },
  mercari: { label: 'Mercari', feePercent: 10, fixedFee: 0, minFee: 0 },
  other: { label: 'Other', feePercent: 10, fixedFee: 0, minFee: 0 },
};

export interface MarketplaceItem {
  id: string;
  title: string;
  platform: MarketplacePlatform;
  url: string;
  askingPrice: number;
  marketPrice: number | null;
  buyShipping: number;
  sellShipping: number;
  feePercent: number;
  fixedFee: number;
  otherCosts: number;
  expiresAt: string | null;
  status: MarketplaceStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FlipInput {
  askingPrice: number;
  marketPrice: number;
  buyShipping?: number;
  sellShipping?: number;
  otherCosts?: number;
  feePercent: number;
  fixedFee?: number;
  minFee?: number;
}

export interface FlipEstimate {
  platformFee: number;
  totalCostsExcludingFee: number;
  netProfit: number;
  /** net / total outlay excluding the platform fee; null when outlay is 0. */
  marginOnCost: number | null;
  /** Market price needed to break even, or null when fee ≥ 100%. */
  breakevenMarketPrice: number | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function assertNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid ${name}: ${String(value)}`);
  }
}

/**
 * Flip profit estimate: buy at asking (+buy shipping), sell at market
 * minus platform fee (percent of market price + fixed, floored at the
 * platform minimum) and seller shipping/other costs.
 */
export function computeFlip(input: FlipInput): FlipEstimate {
  const askingPrice = input.askingPrice;
  const marketPrice = input.marketPrice;
  const buyShipping = input.buyShipping ?? 0;
  const sellShipping = input.sellShipping ?? 0;
  const otherCosts = input.otherCosts ?? 0;
  const fixedFee = input.fixedFee ?? 0;
  const minFee = input.minFee ?? 0;
  const feePercent = input.feePercent;

  assertNonNegative('askingPrice', askingPrice);
  assertNonNegative('marketPrice', marketPrice);
  assertNonNegative('buyShipping', buyShipping);
  assertNonNegative('sellShipping', sellShipping);
  assertNonNegative('otherCosts', otherCosts);
  assertNonNegative('fixedFee', fixedFee);
  assertNonNegative('minFee', minFee);
  if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
    throw new RangeError(`Invalid feePercent: ${String(feePercent)}`);
  }

  const platformFee = round2(Math.max(minFee, (marketPrice * feePercent) / 100 + fixedFee));
  const totalCostsExcludingFee = round2(askingPrice + buyShipping + sellShipping + otherCosts);
  const netProfit = round2(marketPrice - platformFee - totalCostsExcludingFee);
  const marginOnCost = totalCostsExcludingFee > 0 ? netProfit / totalCostsExcludingFee : null;
  const breakevenMarketPrice =
    feePercent >= 100 ? null : round2((totalCostsExcludingFee + fixedFee) / (1 - feePercent / 100));

  return { platformFee, totalCostsExcludingFee, netProfit, marginOnCost, breakevenMarketPrice };
}
