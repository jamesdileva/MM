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
