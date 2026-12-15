import { app, BrowserWindow, dialog, ipcMain, Notification, shell } from 'electron';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { getSchemaVersion, initializeDatabase } from '../backend/database';
import {
  rescoreAll,
  searchOpportunities,
  setOpportunityProbability,
  setOpportunityStatus,
} from '../backend/engine';
import { listAllOpportunities, listOpportunities } from '../backend/opportunities';
import { notifyAfterRun, type AlertCandidate } from '../backend/notifications';
import { loadSeedOpportunities } from '../backend/seed';
import { PoliteHttpClient, MONEY_OS_USER_AGENT } from '../backend/scrapers/http';
import { createRobotPolicyFetcher } from '../backend/scrapers/robots';
import {
  SCRAPER_DEFINITIONS,
  createScrapers,
  filterEnabledScrapers,
  listScraperStatuses,
} from '../backend/scrapers/registry';
import { getLatestFinishedAt } from '../backend/scraperLogs';
import { runScrapers } from '../backend/scrapers/runner';
import { RefreshScheduler } from '../backend/scrapers/scheduler';
import {
  BackupExportChannel,
  DbPingChannel,
  OpportunitiesExportChannel,
  OpportunitiesImportChannel,
  OpportunitiesListChannel,
  OpportunitiesSearchChannel,
  OpportunitiesSetStatusChannel,
  OpportunitiesSetProbabilityChannel,
  ScrapersRunChannel,
  ScrapersListChannel,
  ScrapersSetEnabledChannel,
  SchedulerStatusChannel,
  AnalyticsGetChannel,
  RecommendationsGetChannel,
  DuplicatesListChannel,
  DuplicatesDismissChannel,
  TrendsGetChannel,
  ContentCreateCandidateChannel,
  MarketplaceListChannel,
  MarketplaceCreateChannel,
  MarketplaceUpdateStatusChannel,
  MarketplaceUpdatePricesChannel,
  MarketplaceDeleteChannel,
  MarketplaceImportCompsChannel,
  MarketListChannel,
  MarketAddChannel,
  MarketRemoveChannel,
  MarketRefreshChannel,
  PortfolioListChannel,
  PortfolioAddChannel,
  PortfolioRemoveChannel,
  DividendsListChannel,
  DividendsAddChannel,
  IncomeListChannel,
  IncomeAddChannel,
  IncomeDeleteChannel,
  IncomeRecordFromOpportunityChannel,
  GraphGetChannel,
  GraphGetEntityChannel,
  AssistantAskChannel,
  AssistantBriefingChannel,
  AssistantAskLlmChannel,
  AssistantLlmStatusChannel,
  SettingsGetChannel,
  SettingsSetChannel,
  type FileActionResult,
  type ImportOpportunitiesResult,
  type OpportunityFilter,
} from '../shared/ipc';
import {
  exportDatabaseBackup,
  exportOpportunitiesJson,
  importOpportunitiesJson,
} from '../backend/backup';
import { getSettings, setSettings, setSourceEnabled } from '../backend/settings';
import { getAnalytics } from '../backend/analytics';
import {
  dismissPossibleDuplicate,
  findPossibleDuplicates,
  getRecommendationsSummary,
} from '../backend/recommendations';
import { createContentCandidate, getTrendsSummary } from '../backend/contentTrends';
import {
  createMarketplaceItem,
  deleteMarketplaceItem,
  listMarketplaceItems,
  updateMarketplacePrices,
  updateMarketplaceStatus,
  type CreateMarketplaceItemInput,
  type UpdateMarketplacePricesInput,
} from '../backend/marketplace';
import { importSoldCompsFile } from '../backend/comps';
import {
  addMarketWatch,
  listMarketWatchesWithLatest,
  refreshMarketData,
  removeMarketWatch,
  seedDefaultWatches,
} from '../backend/marketData';
import {
  addDividendEvent,
  addPaperPosition,
  listDividendEvents,
  listPositions,
  removePaperPosition,
} from '../backend/portfolio';
import {
  addIncomeEntry,
  deleteIncomeEntry,
  listIncomeEntries,
  recordIncomeFromOpportunity,
} from '../backend/income';
import { getGraphEntityDetail, getKnowledgeGraph } from '../backend/graph';
import { askAssistant, askAssistantWithLlm, buildTodayBriefing } from '../backend/assistant';
import { checkOllama } from '../backend/ollama';
import {
  PLATFORM_FEES,
  type MarketplacePlatform,
  type MarketplaceStatus,
} from '../shared/marketplace';
import { emptyAnalytics } from '../shared/analytics';
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings';
import type { OpportunityStatus } from '../shared/opportunity';

const OPPORTUNITY_STATUSES: OpportunityStatus[] = ['open', 'completed', 'ignored', 'favorite'];

/** Validates/sanitizes an untrusted renderer filter payload (agents.md IPC rule). */
function sanitizeOpportunityFilter(value: unknown): OpportunityFilter {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const filter: OpportunityFilter = {};
  const stringKeys = [
    'keyword',
    'category',
    'source',
    'country',
    'expiresBefore',
    'preferredCountry',
  ] as const;
  for (const key of stringKeys) {
    if (typeof raw[key] === 'string') {
      filter[key] = raw[key];
    }
  }
  const numberKeys = [
    'minReward',
    'maxReward',
    'maxMinutes',
    'maxDifficulty',
    'maxRisk',
    'expiringWithinDays',
    'minScore',
  ] as const;
  for (const key of numberKeys) {
    if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) {
      filter[key] = raw[key];
    }
  }
  if (
    typeof raw.status === 'string' &&
    OPPORTUNITY_STATUSES.includes(raw.status as OpportunityStatus)
  ) {
    filter.status = raw.status as OpportunityStatus;
  }
  return filter;
}

const MARKETPLACE_STATUSES: MarketplaceStatus[] = ['watching', 'bought', 'passed', 'sold'];

function optionalMoney(value: unknown, field: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid marketplace ${field}`);
  }
  return value;
}

function sanitizeCreateMarketplace(value: unknown): CreateMarketplaceItemInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid marketplace payload');
  }
  const raw = value as Record<string, unknown>;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  const platform = raw.platform;
  if (typeof platform !== 'string' || !(platform in PLATFORM_FEES)) {
    throw new Error(`Invalid platform: ${String(platform)}`);
  }
  const askingPrice = optionalMoney(raw.askingPrice, 'askingPrice');
  if (askingPrice === undefined) {
    throw new Error('Invalid marketplace askingPrice');
  }
  const feePercent = optionalMoney(raw.feePercent, 'feePercent');
  if (feePercent !== undefined && feePercent > 100) {
    throw new Error('Invalid marketplace feePercent');
  }
  return {
    title,
    platform: platform as MarketplacePlatform,
    url: typeof raw.url === 'string' ? raw.url.trim().slice(0, 1000) : '',
    askingPrice,
    marketPrice:
      raw.marketPrice === null ? null : (optionalMoney(raw.marketPrice, 'marketPrice') ?? null),
    buyShipping: optionalMoney(raw.buyShipping, 'buyShipping'),
    sellShipping: optionalMoney(raw.sellShipping, 'sellShipping'),
    feePercent,
    fixedFee: optionalMoney(raw.fixedFee, 'fixedFee'),
    otherCosts: optionalMoney(raw.otherCosts, 'otherCosts'),
    expiresAt:
      raw.expiresAt === null
        ? null
        : typeof raw.expiresAt === 'string'
          ? raw.expiresAt.slice(0, 200)
          : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 500) : '',
  };
}

function sanitizeUpdatePrices(value: unknown): UpdateMarketplacePricesInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid marketplace price patch');
  }
  const raw = value as Record<string, unknown>;
  const patch: UpdateMarketplacePricesInput = {};
  for (const key of [
    'askingPrice',
    'buyShipping',
    'sellShipping',
    'fixedFee',
    'otherCosts',
  ] as const) {
    const checked = optionalMoney(raw[key], key);
    if (checked !== undefined) {
      patch[key] = checked;
    }
  }
  if (raw.marketPrice !== undefined) {
    patch.marketPrice =
      raw.marketPrice === null ? null : (optionalMoney(raw.marketPrice, 'marketPrice') ?? null);
  }
  if (raw.feePercent !== undefined) {
    const fee = optionalMoney(raw.feePercent, 'feePercent');
    if (fee === undefined || fee > 100) {
      throw new Error('Invalid marketplace feePercent');
    }
    patch.feePercent = fee;
  }
  if (raw.expiresAt !== undefined) {
    patch.expiresAt =
      raw.expiresAt === null
        ? null
        : typeof raw.expiresAt === 'string'
          ? raw.expiresAt.slice(0, 200)
          : undefined;
  }
  return patch;
}

function sanitizeStatus(value: unknown): OpportunityStatus {
  if (typeof value === 'string' && OPPORTUNITY_STATUSES.includes(value as OpportunityStatus)) {
    return value as OpportunityStatus;
  }
  throw new Error(`Invalid opportunity status: ${String(value)}`);
}

/** Validates a renderer settings payload; the service re-sanitizes values. */
function sanitizeSettingsPartial(value: unknown): Partial<AppSettings> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const partial: Partial<AppSettings> = {};
  if (raw.theme === 'dark' || raw.theme === 'light') {
    partial.theme = raw.theme;
  }
  if (typeof raw.country === 'string' && /^[A-Za-z]{0,2}$/.test(raw.country)) {
    partial.country = raw.country.toUpperCase();
  }
  if (typeof raw.currency === 'string' && /^[A-Za-z]{3}$/.test(raw.currency)) {
    partial.currency = raw.currency.toUpperCase();
  }
  if (
    raw.scraperFrequency === 'manual' ||
    raw.scraperFrequency === 'hourly' ||
    raw.scraperFrequency === 'daily'
  ) {
    partial.scraperFrequency = raw.scraperFrequency;
  }
  if (typeof raw.notificationsEnabled === 'boolean') {
    partial.notificationsEnabled = raw.notificationsEnabled;
  }
  if (typeof raw.llmEnabled === 'boolean') {
    partial.llmEnabled = raw.llmEnabled;
  }
  if (typeof raw.llmModel === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(raw.llmModel.trim())) {
    partial.llmModel = raw.llmModel.trim();
  }
  return partial;
}

let db: Database.Database | null = null;
let scheduler: RefreshScheduler | null = null;

function displayAlert(alert: AlertCandidate): void {
  console.info(`[money-os] notification: ${alert.title} — ${alert.message}`);
  if (!Notification.isSupported()) {
    return;
  }
  const notification = new Notification({ title: alert.title, body: alert.message });
  notification.on('click', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) {
        win.restore();
      }
      win.focus();
    }
  });
  notification.show();
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    show: false,
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Official-page links open in the system browser, never in-app (D7 link-out).
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url).catch((err: unknown) => {
        console.error('[money-os] failed to open external link', url, err);
      });
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, '../../dist/renderer/index.html'));
  }
}

app.whenReady().then(() => {
  const dbPath = join(app.getPath('userData'), 'money-os.db');
  db = initializeDatabase(dbPath);
  const seedSummary = loadSeedOpportunities(db);
  console.info(
    `[money-os] seed loaded: ${seedSummary.inserted} inserted, ${seedSummary.duplicates} duplicates, ${seedSummary.failures.length} failures`,
  );
  const rescoreSummary = rescoreAll(db);
  console.info(
    `[money-os] scores: ${rescoreSummary.scored} scored, ${rescoreSummary.unscored} unscored, ${rescoreSummary.updated} updated`,
  );
  if (seedDefaultWatches(db) > 0) {
    console.info('[money-os] seeded default market watches (UST10Y, BTC)');
  }

  ipcMain.handle(DbPingChannel, () => ({
    initialized: db !== null,
    schemaVersion: db ? getSchemaVersion(db) : 0,
  }));

  ipcMain.handle(OpportunitiesListChannel, () => (db ? listOpportunities(db) : []));

  ipcMain.handle(OpportunitiesSearchChannel, (_event, filter: unknown) =>
    db ? searchOpportunities(db, sanitizeOpportunityFilter(filter)) : [],
  );

  ipcMain.handle(OpportunitiesSetStatusChannel, (_event, id: unknown, status: unknown) => {
    if (!db || typeof id !== 'string' || id === '' || id.length > 200) {
      return null;
    }
    return setOpportunityStatus(db, id, sanitizeStatus(status)) ?? null;
  });

  ipcMain.handle(
    OpportunitiesSetProbabilityChannel,
    (_event, id: unknown, probability: unknown) => {
      if (!db || typeof id !== 'string' || id === '' || id.length > 200) {
        return null;
      }
      if (
        probability !== null &&
        (typeof probability !== 'number' ||
          !Number.isFinite(probability) ||
          probability <= 0 ||
          probability > 1)
      ) {
        throw new Error(`Invalid probability: ${String(probability)}`);
      }
      return setOpportunityProbability(db, id, probability) ?? null;
    },
  );

  // Manual-refresh scrapers (D7 allowlist: Federal Register pilot).
  // Robots policy is fetched through a plain GET; the API call itself
  // goes through PoliteHttpClient (rate limit + conditional GET).
  const getRobotPolicy = createRobotPolicyFetcher(async (url) => {
    const response = await fetch(url, {
      headers: { 'User-Agent': MONEY_OS_USER_AGENT },
      signal: AbortSignal.timeout(15000),
    });
    return { status: response.status, text: await response.text() };
  });
  const httpClient = new PoliteHttpClient();
  const allScrapers = createScrapers(
    {
      http: httpClient,
      getRobotPolicy,
    },
    db,
  );

  scheduler = new RefreshScheduler({
    db,
    getScrapers: () => (db ? filterEnabledScrapers(db, allScrapers) : []),
    getFrequency: () => (db ? getSettings(db).scraperFrequency : 'manual'),
    execute: async (database, enabled) => {
      const beforeIds = new Set(listAllOpportunities(database).map((o) => o.id));
      const summaries = await runScrapers(database, enabled);
      rescoreAll(database);
      const inserted = listAllOpportunities(database).filter((o) => !beforeIds.has(o.id));
      const claimed = notifyAfterRun(database, inserted, { display: displayAlert });
      console.info(`[money-os] notifications: ${claimed.length} sent`);
      const marketResult = await refreshMarketData(database, httpClient);
      console.info(
        `[money-os] market data: ${marketResult.recorded} snapshots` +
          (marketResult.errors.length > 0 ? `, errors: ${marketResult.errors.join('; ')}` : ''),
      );
      return summaries;
    },
    onError: (err) => console.error('[money-os] scheduled refresh failed', err),
  });

  ipcMain.handle(ScrapersRunChannel, async () => {
    if (!db || !scheduler) {
      return [];
    }
    return scheduler.runNow();
  });

  ipcMain.handle(ScrapersListChannel, () => (db ? listScraperStatuses(db) : []));

  ipcMain.handle(ScrapersSetEnabledChannel, (_event, id: unknown, enabled: unknown) => {
    if (!db) {
      return [];
    }
    if (
      typeof id !== 'string' ||
      typeof enabled !== 'boolean' ||
      !SCRAPER_DEFINITIONS.some((definition) => definition.id === id)
    ) {
      throw new Error('Invalid source toggle payload');
    }
    setSourceEnabled(db, id, enabled);
    return listScraperStatuses(db);
  });

  ipcMain.handle(AnalyticsGetChannel, () => (db ? getAnalytics(db) : emptyAnalytics()));

  ipcMain.handle(RecommendationsGetChannel, () =>
    db ? getRecommendationsSummary(db) : { recommendations: [], trends: [] },
  );

  ipcMain.handle(DuplicatesListChannel, () => (db ? findPossibleDuplicates(db) : []));

  ipcMain.handle(DuplicatesDismissChannel, (_event, fingerprint: unknown) => {
    if (!db) {
      return [];
    }
    if (typeof fingerprint !== 'string' || !fingerprint.includes('|') || fingerprint.length > 500) {
      throw new Error('Invalid possible-duplicate fingerprint');
    }
    return dismissPossibleDuplicate(db, fingerprint);
  });

  ipcMain.handle(TrendsGetChannel, () =>
    db ? getTrendsSummary(db) : { clusters: [], candidates: [] },
  );

  ipcMain.handle(ContentCreateCandidateChannel, (_event, candidate: unknown) => {
    if (!db) {
      return { inserted: 0, duplicates: 0, failures: [] };
    }
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
      throw new Error('Invalid content candidate payload');
    }
    const raw = candidate as Record<string, unknown>;
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    const description = typeof raw.description === 'string' ? raw.description.trim() : '';
    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
          .map((t) => t.trim().slice(0, 50))
          .slice(0, 10)
      : [];
    if (title === '' || title.length > 200 || description.length > 1000) {
      throw new Error('Invalid content candidate payload');
    }
    const summary = createContentCandidate(db, { title, description, tags });
    return {
      inserted: summary.inserted,
      duplicates: summary.duplicates,
      failures: summary.failures,
    };
  });

  ipcMain.handle(MarketplaceListChannel, () => (db ? listMarketplaceItems(db) : []));

  ipcMain.handle(MarketplaceCreateChannel, (_event, input: unknown) => {
    if (!db) {
      throw new Error('Database unavailable');
    }
    return createMarketplaceItem(db, sanitizeCreateMarketplace(input));
  });

  ipcMain.handle(MarketplaceUpdateStatusChannel, (_event, id: unknown, status: unknown) => {
    if (!db || typeof id !== 'string' || id === '') {
      return null;
    }
    if (typeof status !== 'string' || !MARKETPLACE_STATUSES.includes(status as MarketplaceStatus)) {
      throw new Error(`Invalid marketplace status: ${String(status)}`);
    }
    return updateMarketplaceStatus(db, id, status as MarketplaceStatus) ?? null;
  });

  ipcMain.handle(MarketplaceUpdatePricesChannel, (_event, id: unknown, patch: unknown) => {
    if (!db || typeof id !== 'string' || id === '') {
      return null;
    }
    return updateMarketplacePrices(db, id, sanitizeUpdatePrices(patch)) ?? null;
  });

  ipcMain.handle(MarketplaceDeleteChannel, (_event, id: unknown) => {
    if (!db || typeof id !== 'string') {
      return false;
    }
    return deleteMarketplaceItem(db, id);
  });

  ipcMain.handle(MarketplaceImportCompsChannel, async () => {
    if (!db) {
      return { cancelled: true, parsed: 0, skipped: 0, matched: [], unmatched: 0 };
    }
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import sold comps CSV (your own export)',
      properties: ['openFile'],
      filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }],
    });
    const filePath = filePaths[0];
    if (canceled || !filePath) {
      return { cancelled: true, parsed: 0, skipped: 0, matched: [], unmatched: 0 };
    }
    const result = importSoldCompsFile(db, filePath);
    const claimed = notifyAfterRun(db, [], { display: displayAlert });
    console.info(
      `[money-os] comps import: parsed=${result.parsed} matched=${result.matched.length} notifications=${claimed.length} sent`,
    );
    return {
      cancelled: false,
      parsed: result.parsed,
      skipped: result.skipped,
      matched: result.matched,
      unmatched: result.unmatched,
    };
  });

  ipcMain.handle(MarketListChannel, () => (db ? listMarketWatchesWithLatest(db) : []));

  ipcMain.handle(MarketAddChannel, (_event, input: unknown) => {
    if (!db) {
      return [];
    }
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new Error('Invalid market watch payload');
    }
    const raw = input as Record<string, unknown>;
    const symbol = typeof raw.symbol === 'string' ? raw.symbol : '';
    const kind = raw.kind;
    if (kind !== 'stock' && kind !== 'crypto' && kind !== 'series') {
      throw new Error(`Invalid market watch kind: ${String(kind)}`);
    }
    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 100) : '';
    addMarketWatch(db, { symbol, kind, label });
    return listMarketWatchesWithLatest(db);
  });

  ipcMain.handle(MarketRemoveChannel, (_event, id: unknown) => {
    if (!db || typeof id !== 'string') {
      return false;
    }
    return removeMarketWatch(db, id);
  });

  ipcMain.handle(MarketRefreshChannel, async () => {
    if (!db) {
      return { recorded: 0, errors: ['Database unavailable'] };
    }
    return refreshMarketData(db, httpClient);
  });

  ipcMain.handle(PortfolioListChannel, () => (db ? listPositions(db) : []));

  ipcMain.handle(PortfolioAddChannel, (_event, input: unknown) => {
    if (!db || typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new Error('Invalid paper position payload');
    }
    const raw = input as Record<string, unknown>;
    if (typeof raw.watchId !== 'string' || raw.watchId === '') {
      throw new Error('Invalid paper position watchId');
    }
    const quantity = raw.quantity;
    const avgCost = raw.avgCost;
    if (
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      typeof avgCost !== 'number' ||
      !Number.isFinite(avgCost) ||
      avgCost < 0
    ) {
      throw new Error('Invalid paper position quantity/avgCost');
    }
    addPaperPosition(db, { watchId: raw.watchId, quantity, avgCost });
    return listPositions(db);
  });

  ipcMain.handle(PortfolioRemoveChannel, (_event, id: unknown) => {
    if (!db || typeof id !== 'string') {
      return false;
    }
    return removePaperPosition(db, id);
  });

  ipcMain.handle(DividendsListChannel, () => (db ? listDividendEvents(db) : []));

  ipcMain.handle(DividendsAddChannel, (_event, input: unknown) => {
    if (!db || typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new Error('Invalid dividend payload');
    }
    const raw = input as Record<string, unknown>;
    if (
      typeof raw.symbol !== 'string' ||
      typeof raw.exDate !== 'string' ||
      typeof raw.payDate !== 'string' ||
      typeof raw.amountPerShare !== 'number'
    ) {
      throw new Error('Invalid dividend payload');
    }
    addDividendEvent(db, {
      symbol: raw.symbol,
      exDate: raw.exDate,
      payDate: raw.payDate,
      amountPerShare: raw.amountPerShare,
    });
    return listDividendEvents(db);
  });

  ipcMain.handle(IncomeListChannel, () => (db ? listIncomeEntries(db) : []));

  ipcMain.handle(IncomeAddChannel, (_event, input: unknown) => {
    if (!db || typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new Error('Invalid income payload');
    }
    const raw = input as Record<string, unknown>;
    if (typeof raw.amount !== 'number' || typeof raw.label !== 'string') {
      throw new Error('Invalid income payload');
    }
    return addIncomeEntry(db, {
      amount: raw.amount,
      label: raw.label,
      category: typeof raw.category === 'string' ? raw.category : undefined,
      currency: typeof raw.currency === 'string' ? raw.currency : undefined,
      occurredAt: typeof raw.occurredAt === 'string' ? raw.occurredAt : undefined,
      notes: typeof raw.notes === 'string' ? raw.notes : undefined,
    });
  });

  ipcMain.handle(IncomeDeleteChannel, (_event, id: unknown) => {
    if (!db || typeof id !== 'string') {
      return false;
    }
    return deleteIncomeEntry(db, id);
  });

  ipcMain.handle(IncomeRecordFromOpportunityChannel, (_event, id: unknown) => {
    if (!db || typeof id !== 'string' || id === '') {
      throw new Error('Invalid opportunity id');
    }
    return recordIncomeFromOpportunity(db, id);
  });

  ipcMain.handle(GraphGetChannel, () => (db ? getKnowledgeGraph(db) : { nodes: [], edges: [] }));

  ipcMain.handle(GraphGetEntityChannel, (_event, nodeId: unknown) => {
    if (!db || typeof nodeId !== 'string' || nodeId === '' || nodeId.length > 200) {
      throw new Error('Invalid graph node id');
    }
    return getGraphEntityDetail(db, nodeId);
  });

  ipcMain.handle(AssistantAskChannel, (_event, question: unknown) => {
    if (!db || typeof question !== 'string' || question.trim().length > 500) {
      throw new Error('Invalid assistant question');
    }
    return askAssistant(db, question);
  });

  ipcMain.handle(AssistantBriefingChannel, () =>
    db
      ? buildTodayBriefing(db)
      : {
          newLast7Days: 0,
          expiringSoon7Days: 0,
          topRecommendationTitle: null,
          incomeThisMonth: 0,
        },
  );

  ipcMain.handle(AssistantAskLlmChannel, async (_event, question: unknown) => {
    if (!db || typeof question !== 'string' || question.trim().length > 500) {
      throw new Error('Invalid assistant question');
    }
    return askAssistantWithLlm(db, question);
  });

  ipcMain.handle(AssistantLlmStatusChannel, async () => {
    const settings = db ? getSettings(db) : { ...DEFAULT_SETTINGS };
    const ollama = await checkOllama();
    return {
      enabled: settings.llmEnabled,
      model: settings.llmModel,
      reachable: ollama.reachable,
      models: ollama.models,
    };
  });

  ipcMain.handle(SchedulerStatusChannel, () => ({
    frequency: db ? getSettings(db).scraperFrequency : 'manual',
    running: scheduler?.isRunning ?? false,
    nextRunAt: scheduler?.nextRunAt() ?? null,
    lastRunAt: db ? getLatestFinishedAt(db) : null,
  }));

  ipcMain.handle(SettingsGetChannel, () => (db ? getSettings(db) : { ...DEFAULT_SETTINGS }));

  ipcMain.handle(SettingsSetChannel, (_event, partial: unknown) => {
    if (!db) {
      return { ...DEFAULT_SETTINGS };
    }
    const updated = setSettings(db, sanitizeSettingsPartial(partial));
    scheduler?.reschedule();
    return updated;
  });

  ipcMain.handle(BackupExportChannel, async (): Promise<FileActionResult> => {
    if (!db) {
      return { cancelled: true };
    }
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export database backup',
      defaultPath: 'money-os-backup.db',
      filters: [{ name: 'SQLite database', extensions: ['db'] }],
    });
    if (canceled || !filePath) {
      return { cancelled: true };
    }
    exportDatabaseBackup(db, filePath);
    return { cancelled: false, path: filePath };
  });

  ipcMain.handle(OpportunitiesExportChannel, async (): Promise<FileActionResult> => {
    if (!db) {
      return { cancelled: true };
    }
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export opportunities JSON',
      defaultPath: 'money-os-export.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) {
      return { cancelled: true };
    }
    const { exported } = exportOpportunitiesJson(db, filePath);
    return { cancelled: false, path: filePath, exported };
  });

  ipcMain.handle(OpportunitiesImportChannel, async (): Promise<ImportOpportunitiesResult> => {
    if (!db) {
      return { cancelled: true };
    }
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import opportunities JSON',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    const filePath = filePaths[0];
    if (canceled || !filePath) {
      return { cancelled: true };
    }
    const summary = importOpportunitiesJson(db, filePath);
    rescoreAll(db);
    return {
      cancelled: false,
      path: filePath,
      inserted: summary.inserted,
      duplicates: summary.duplicates,
      failures: summary.failures,
    };
  });

  createWindow();
  scheduler.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('quit', () => {
  scheduler?.stop();
  scheduler = null;
  db?.close();
  db = null;
});
