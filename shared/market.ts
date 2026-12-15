/** Investment-research watchlist types shared by backend and renderer. */

export type MarketWatchKind = 'stock' | 'crypto' | 'series';

export interface MarketWatch {
  id: string;
  symbol: string;
  kind: MarketWatchKind;
  label: string;
  createdAt: string;
}

export interface MarketSnapshot {
  id: number;
  watchId: string;
  symbol: string;
  kind: MarketWatchKind;
  value: number;
  unit: string;
  observedAt: string;
  source: string;
}

export interface MarketWatchWithLatest extends MarketWatch {
  latestValue: number | null;
  latestUnit: string | null;
  latestObservedAt: string | null;
}

export interface PaperPosition {
  id: string;
  watchId: string;
  symbol: string;
  kind: MarketWatchKind;
  quantity: number;
  avgCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface PositionView extends PaperPosition {
  latestValue: number | null;
  currentValue: number | null;
  costBasis: number;
  gainLoss: number | null;
  /** gain / cost basis; null when cost basis is 0 or no price yet. */
  gainPct: number | null;
  /** Share of total priced portfolio value (0..1); null when unpriced/no total. */
  allocationPct: number | null;
}

export interface DividendEvent {
  id: string;
  symbol: string;
  exDate: string;
  payDate: string;
  amountPerShare: number;
  createdAt: string;
}
