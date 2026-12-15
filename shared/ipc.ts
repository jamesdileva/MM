/** IPC channel names + bridge types shared by main, preload, and renderer. */

import type { Opportunity, OpportunityStatus } from './opportunity';
import type { AnalyticsSummary } from './analytics';
import type { SchedulerStatus, ScraperRunSummary, ScraperSourceStatus } from './scraper';
import type { PossibleDuplicatePair, RecommendationsSummary } from './recommendations';
import type { ContentCandidate, TrendsSummary } from './content';
import type { DividendEvent, MarketWatchKind, MarketWatchWithLatest, PositionView } from './market';
import type { IncomeEntry } from './income';
import type { AssistantAnswer, TodayBriefing } from './assistant';
import type { GraphEntityDetail, KnowledgeGraph } from './graph';
import type { MarketplaceItem, MarketplacePlatform, MarketplaceStatus } from './marketplace';
import type { AppSettings } from './settings';

export const DbPingChannel = 'db:ping';
export const OpportunitiesListChannel = 'opportunities:list';
export const OpportunitiesSearchChannel = 'opportunities:search';
export const OpportunitiesSetStatusChannel = 'opportunities:set-status';
export const OpportunitiesSetProbabilityChannel = 'opportunities:set-probability';
export const ScrapersRunChannel = 'scrapers:run';
export const ScrapersListChannel = 'scrapers:list';
export const ScrapersSetEnabledChannel = 'scrapers:set-enabled';
export const SchedulerStatusChannel = 'scheduler:status';
export const AnalyticsGetChannel = 'analytics:get';
export const RecommendationsGetChannel = 'recommendations:get';
export const DuplicatesListChannel = 'duplicates:list';
export const DuplicatesDismissChannel = 'duplicates:dismiss';
export const TrendsGetChannel = 'trends:get';
export const ContentCreateCandidateChannel = 'content:create-candidate';
export const MarketplaceListChannel = 'marketplace:list';
export const MarketplaceCreateChannel = 'marketplace:create';
export const MarketplaceUpdateStatusChannel = 'marketplace:update-status';
export const MarketplaceUpdatePricesChannel = 'marketplace:update-prices';
export const MarketplaceDeleteChannel = 'marketplace:delete';
export const MarketplaceImportCompsChannel = 'marketplace:import-comps';
export const MarketListChannel = 'market:list';
export const MarketAddChannel = 'market:add';
export const MarketRemoveChannel = 'market:remove';
export const MarketRefreshChannel = 'market:refresh';
export const PortfolioListChannel = 'portfolio:list';
export const PortfolioAddChannel = 'portfolio:add';
export const PortfolioRemoveChannel = 'portfolio:remove';
export const DividendsListChannel = 'dividends:list';
export const DividendsAddChannel = 'dividends:add';
export const IncomeListChannel = 'income:list';
export const IncomeAddChannel = 'income:add';
export const IncomeDeleteChannel = 'income:delete';
export const IncomeRecordFromOpportunityChannel = 'income:record-from-opportunity';
export const GraphGetChannel = 'graph:get';
export const GraphGetEntityChannel = 'graph:get-entity';
export const AssistantAskChannel = 'assistant:ask';
export const AssistantBriefingChannel = 'assistant:briefing';
export const AssistantAskLlmChannel = 'assistant:ask-llm';
export const AssistantLlmStatusChannel = 'assistant:llm-status';

export interface LlmStatus {
  enabled: boolean;
  model: string;
  reachable: boolean;
  models: string[];
}

export interface AddIncomePayload {
  amount: number;
  label: string;
  category?: string;
  currency?: string;
  occurredAt?: string;
  notes?: string;
}

export interface RefreshMarketResult {
  recorded: number;
  errors: string[];
}

export interface ImportCompsResult {
  cancelled: boolean;
  parsed: number;
  skipped: number;
  matched: { itemId: string; title: string; medianPrice: number; compCount: number }[];
  unmatched: number;
}

export interface CreateMarketplaceItemPayload {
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

export interface UpdateMarketplacePricesPayload {
  askingPrice?: number;
  marketPrice?: number | null;
  buyShipping?: number;
  sellShipping?: number;
  feePercent?: number;
  fixedFee?: number;
  otherCosts?: number;
  expiresAt?: string | null;
}

export interface CreateContentCandidateResult {
  inserted: number;
  duplicates: number;
  failures: { title: string; error: string }[];
}
export const SettingsGetChannel = 'settings:get';
export const SettingsSetChannel = 'settings:set';
export const BackupExportChannel = 'backup:export-db';
export const OpportunitiesExportChannel = 'opportunities:export-json';
export const OpportunitiesImportChannel = 'opportunities:import-json';

export interface FileActionResult {
  cancelled: boolean;
  path?: string;
  exported?: number;
}

export interface ImportOpportunitiesResult {
  cancelled: boolean;
  path?: string;
  inserted?: number;
  duplicates?: number;
  failures?: { title: string; error: string }[];
}

/**
 * Engine search filter (Sprint 2 semantics live in backend/engine.ts).
 * Defined here so renderer, preload, main, and engine share one shape.
 */
export interface OpportunityFilter {
  /** Case-insensitive substring across title, description, requirements, tags, category. */
  keyword?: string;
  /** Exact match, case-insensitive. */
  category?: string;
  /** Exact match, case-insensitive. */
  source?: string;
  /** Exact match, case-insensitive. */
  country?: string;
  status?: OpportunityStatus;
  /** Inclusive reward bounds. */
  minReward?: number;
  maxReward?: number;
  /** Inclusive upper bounds. Unspecified (0) values are excluded when a bound is set. */
  maxMinutes?: number;
  maxDifficulty?: number;
  maxRisk?: number;
  /** Only opportunities expiring at or before this ISO/date value. Unparseable bounds match nothing. */
  expiresBefore?: string;
  /** Only opportunities expiring within this many days from `now` (not yet expired). */
  expiringWithinDays?: number;
  /** Minimum computed v2 score; unscored (null) never matches. */
  minScore?: number;
  /** Sort tiebreak only (never a filter): matching-country items rank first at equal score. */
  preferredCountry?: string;
  /** Injectable clock (ISO string) for expiry-window filters; defaults to real now. */
  now?: string;
}

export interface DbPingResult {
  initialized: boolean;
  schemaVersion: number;
}

export interface MoneyOSBridge {
  pingDb: () => Promise<DbPingResult>;
  listOpportunities: () => Promise<Opportunity[]>;
  searchOpportunities: (filter: OpportunityFilter) => Promise<Opportunity[]>;
  setOpportunityStatus: (id: string, status: OpportunityStatus) => Promise<Opportunity | null>;
  setOpportunityProbability: (
    id: string,
    probability: number | null,
  ) => Promise<Opportunity | null>;
  runScrapers: () => Promise<ScraperRunSummary[]>;
  listScrapers: () => Promise<ScraperSourceStatus[]>;
  setSourceEnabled: (id: string, enabled: boolean) => Promise<ScraperSourceStatus[]>;
  getSchedulerStatus: () => Promise<SchedulerStatus>;
  getAnalytics: () => Promise<AnalyticsSummary>;
  getRecommendations: () => Promise<RecommendationsSummary>;
  listPossibleDuplicates: () => Promise<PossibleDuplicatePair[]>;
  dismissPossibleDuplicate: (fingerprint: string) => Promise<PossibleDuplicatePair[]>;
  getTrends: () => Promise<TrendsSummary>;
  createContentCandidate: (candidate: ContentCandidate) => Promise<CreateContentCandidateResult>;
  listMarketplaceItems: () => Promise<MarketplaceItem[]>;
  createMarketplaceItem: (input: CreateMarketplaceItemPayload) => Promise<MarketplaceItem>;
  updateMarketplaceStatus: (
    id: string,
    status: MarketplaceStatus,
  ) => Promise<MarketplaceItem | null>;
  updateMarketplacePrices: (
    id: string,
    patch: UpdateMarketplacePricesPayload,
  ) => Promise<MarketplaceItem | null>;
  deleteMarketplaceItem: (id: string) => Promise<boolean>;
  importSoldComps: () => Promise<ImportCompsResult>;
  listMarketWatches: () => Promise<MarketWatchWithLatest[]>;
  addMarketWatch: (input: {
    symbol: string;
    kind: MarketWatchKind;
    label?: string;
  }) => Promise<MarketWatchWithLatest[]>;
  removeMarketWatch: (id: string) => Promise<boolean>;
  refreshMarketData: () => Promise<RefreshMarketResult>;
  listPortfolio: () => Promise<PositionView[]>;
  addPaperPosition: (input: {
    watchId: string;
    quantity: number;
    avgCost: number;
  }) => Promise<PositionView[]>;
  removePaperPosition: (id: string) => Promise<boolean>;
  listDividends: () => Promise<DividendEvent[]>;
  addDividend: (input: {
    symbol: string;
    exDate: string;
    payDate: string;
    amountPerShare: number;
  }) => Promise<DividendEvent[]>;
  listIncome: () => Promise<IncomeEntry[]>;
  addIncome: (input: AddIncomePayload) => Promise<IncomeEntry>;
  deleteIncome: (id: string) => Promise<boolean>;
  recordIncomeFromOpportunity: (opportunityId: string) => Promise<IncomeEntry>;
  getKnowledgeGraph: () => Promise<KnowledgeGraph>;
  getGraphEntity: (nodeId: string) => Promise<GraphEntityDetail>;
  askAssistant: (question: string) => Promise<AssistantAnswer>;
  getTodayBriefing: () => Promise<TodayBriefing>;
  askAssistantLlm: (question: string) => Promise<AssistantAnswer>;
  getLlmStatus: () => Promise<LlmStatus>;
  getSettings: () => Promise<AppSettings>;
  setSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  exportDatabaseBackup: () => Promise<FileActionResult>;
  exportOpportunitiesJson: () => Promise<FileActionResult>;
  importOpportunitiesJson: () => Promise<ImportOpportunitiesResult>;
}

declare global {
  interface Window {
    moneyOS?: MoneyOSBridge;
  }
}
