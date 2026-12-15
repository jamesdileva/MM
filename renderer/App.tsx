import { useCallback, useEffect, useMemo, useState } from 'react';
import type { OpportunityFilter } from '../shared/ipc';
import type { SchedulerStatus, ScraperSourceStatus } from '../shared/scraper';
import type { AnalyticsSummary } from '../shared/analytics';
import type { ContentCandidate, TrendsSummary } from '../shared/content';
import type { AssistantAnswer, TodayBriefing } from '../shared/assistant';
import type { LlmStatus } from '../shared/ipc';
import type {
  DividendEvent,
  MarketWatchKind,
  MarketWatchWithLatest,
  PositionView,
} from '../shared/market';
import type {
  AddIncomePayload,
  CreateMarketplaceItemPayload,
  UpdateMarketplacePricesPayload,
} from '../shared/ipc';
import type { IncomeEntry } from '../shared/income';
import type { GraphEntityDetail, KnowledgeGraph } from '../shared/graph';
import type { MarketplaceItem, MarketplaceStatus } from '../shared/marketplace';
import type { PossibleDuplicatePair, RecommendationsSummary } from '../shared/recommendations';
import type { Opportunity, OpportunityStatus } from '../shared/opportunity';
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings';
import DetailsPanel from './components/DetailsPanel';
import FilterBar from './components/FilterBar';
import OpportunityCard from './components/OpportunityCard';
import AnalyticsPanel from './components/AnalyticsPanel';
import RecommendationsPanel from './components/RecommendationsPanel';
import TrendsPanel from './components/TrendsPanel';
import MarketPanel from './components/MarketPanel';
import PortfolioPanel from './components/PortfolioPanel';
import IncomePanel from './components/IncomePanel';
import KnowledgePanel from './components/KnowledgePanel';
import LearningPanel from './components/LearningPanel';
import AssistantPanel from './components/AssistantPanel';
import MarketplacePanel from './components/MarketplacePanel';
import SettingsPanel from './components/SettingsPanel';
import SourcesPanel from './components/SourcesPanel';
import { useOpportunities } from './hooks/useOpportunities';
import { formatMoneyAmount, formatReward } from './lib/format';
import {
  computeStats,
  contentOpportunities,
  expiringSoon,
  highestReward,
  quickestMoney,
  recentlyAdded,
  sortOpportunities,
  topByScore,
  type DashboardSort,
} from './lib/selectors';
import styles from './App.module.css';

type DbStatus =
  | { state: 'bridge-missing' }
  | { state: 'loading' }
  | { state: 'ready'; schemaVersion: number }
  | { state: 'error'; message: string };

function DbStatusLine({ status }: { status: DbStatus }) {
  switch (status.state) {
    case 'bridge-missing':
      return <p>Database bridge unavailable — open in Electron (`npm start`) to check SQLite.</p>;
    case 'loading':
      return <p>Checking local database…</p>;
    case 'ready':
      return <p>Local SQLite database ready (schema v{status.schemaVersion}).</p>;
    case 'error':
      return <p>Database check failed: {status.message}</p>;
  }
}

function Section({
  title,
  items,
  selectedId,
  onSelect,
  currency,
}: {
  title: string;
  items: Opportunity[];
  selectedId: string | null;
  onSelect: (opportunity: Opportunity) => void;
  currency: string;
}) {
  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {items.length === 0 ? (
        <p className={styles.empty}>Nothing here yet.</p>
      ) : (
        <div className={styles.sectionList}>
          {items.map((opportunity) => (
            <OpportunityCard
              key={opportunity.id}
              opportunity={opportunity}
              onSelect={onSelect}
              selected={opportunity.id === selectedId}
              currency={currency}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [status, setStatus] = useState<DbStatus>({ state: 'loading' });
  const [filter, setFilter] = useState<OpportunityFilter>({ status: 'open' });
  const [sort, setSort] = useState<DashboardSort>('score');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS });
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const [scraperSources, setScraperSources] = useState<ScraperSourceStatus[]>([]);
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(null);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary | null>(null);
  const [recommendationsSummary, setRecommendationsSummary] =
    useState<RecommendationsSummary | null>(null);
  const [possibleDuplicates, setPossibleDuplicates] = useState<PossibleDuplicatePair[]>([]);
  const [trendsSummary, setTrendsSummary] = useState<TrendsSummary | null>(null);
  const [addedCandidateKeys, setAddedCandidateKeys] = useState<string[]>([]);
  const [incomeEntries, setIncomeEntries] = useState<IncomeEntry[]>([]);
  const [briefing, setBriefing] = useState<TodayBriefing | null>(null);
  const [llmStatus, setLlmStatus] = useState<LlmStatus | null>(null);
  const [knowledgeGraph, setKnowledgeGraph] = useState<KnowledgeGraph | null>(null);
  const [graphDetail, setGraphDetail] = useState<GraphEntityDetail | null>(null);
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[]>([]);
  const [marketplaceMessage, setMarketplaceMessage] = useState<string | null>(null);
  const [marketWatches, setMarketWatches] = useState<MarketWatchWithLatest[]>([]);
  const [marketMessage, setMarketMessage] = useState<string | null>(null);
  const [marketRefreshing, setMarketRefreshing] = useState(false);
  const [positions, setPositions] = useState<PositionView[]>([]);
  const [dividends, setDividends] = useState<DividendEvent[]>([]);

  const { feed, openItems, allItems, loading, error, reload } = useOpportunities(filter);

  const loadSources = useCallback(async (): Promise<void> => {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    try {
      const [
        loadedSources,
        loadedStatus,
        loadedAnalytics,
        loadedRecs,
        loadedDuplicates,
        loadedTrends,
        loadedMarketplace,
        loadedMarket,
        loadedPositions,
        loadedDividends,
        loadedIncome,
        loadedGraph,
        loadedBriefing,
        loadedLlmStatus,
      ] = await Promise.all([
        bridge.listScrapers(),
        bridge.getSchedulerStatus(),
        bridge.getAnalytics(),
        bridge.getRecommendations(),
        bridge.listPossibleDuplicates(),
        bridge.getTrends(),
        bridge.listMarketplaceItems(),
        bridge.listMarketWatches(),
        bridge.listPortfolio(),
        bridge.listDividends(),
        bridge.listIncome(),
        bridge.getKnowledgeGraph(),
        bridge.getTodayBriefing(),
        bridge.getLlmStatus(),
      ]);
      setScraperSources(loadedSources);
      setSchedulerStatus(loadedStatus);
      setAnalyticsSummary(loadedAnalytics);
      setRecommendationsSummary(loadedRecs);
      setPossibleDuplicates(loadedDuplicates);
      setTrendsSummary(loadedTrends);
      setMarketplaceItems(loadedMarketplace);
      setMarketWatches(loadedMarket);
      setPositions(loadedPositions);
      setDividends(loadedDividends);
      setIncomeEntries(loadedIncome);
      setBriefing(loadedBriefing);
      setLlmStatus(loadedLlmStatus);
      setKnowledgeGraph(loadedGraph);
    } catch {
      // Status panel is best-effort; dashboard data errors surface separately.
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const schedulerLine = useMemo(() => {
    if (!schedulerStatus) {
      return 'Scheduled refresh status unavailable.';
    }
    if (schedulerStatus.running) {
      return 'Refresh running…';
    }
    if (schedulerStatus.nextRunAt) {
      return `Next scheduled refresh: ${new Date(schedulerStatus.nextRunAt).toLocaleString()}`;
    }
    return 'Scheduled refresh: manual only.';
  }, [schedulerStatus]);

  useEffect(() => {
    const bridge = window.moneyOS;
    if (!bridge) {
      setStatus({ state: 'bridge-missing' });
      return;
    }
    let cancelled = false;
    bridge
      .pingDb()
      .then((result) => {
        if (!cancelled) {
          setStatus({ state: 'ready', schemaVersion: result.schemaVersion });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStatus({
            state: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    let cancelled = false;
    bridge
      .getSettings()
      .then((loaded) => {
        if (!cancelled) {
          setSettings(loaded);
          if (loaded.country) {
            setFilter((prev) => ({ ...prev, preferredCountry: loaded.country }));
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const stats = useMemo(() => computeStats(allItems), [allItems]);
  const categories = useMemo(
    () => [...new Set(allItems.map((o) => o.category))].sort(),
    [allItems],
  );
  const sources = useMemo(() => [...new Set(allItems.map((o) => o.source))].sort(), [allItems]);
  const sortedFeed = useMemo(() => sortOpportunities(feed, sort), [feed, sort]);

  const selected = useMemo(() => {
    if (selectedId === null) {
      return null;
    }
    return (
      allItems.find((o) => o.id === selectedId) ??
      feed.find((o) => o.id === selectedId) ??
      openItems.find((o) => o.id === selectedId) ??
      null
    );
  }, [selectedId, allItems, feed, openItems]);

  async function handleStatusChange(id: string, nextStatus: OpportunityStatus): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    setActionError(null);
    try {
      await bridge.setOpportunityStatus(id, nextStatus);
      await reload();
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleProbabilityChange(id: string, probability: number | null): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    setActionError(null);
    try {
      await bridge.setOpportunityProbability(id, probability);
      await reload();
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRefresh() {
    const bridge = window.moneyOS;
    if (!bridge || refreshing) {
      return;
    }
    setRefreshing(true);
    setRefreshMessage(null);
    try {
      const summaries = await bridge.runScrapers();
      const summary = summaries[0];
      if (!summary) {
        setRefreshMessage('Refresh produced no results.');
      } else if (summary.error) {
        setRefreshMessage(`Refresh failed: ${summary.error}`);
      } else if (summary.notModified) {
        setRefreshMessage('Government notices up to date (no changes).');
      } else {
        setRefreshMessage(
          `Refreshed: fetched ${summary.fetched}, inserted ${summary.inserted}, ` +
            `duplicates ${summary.duplicates}.`,
        );
      }
      await reload();
      await loadSources();
    } catch (err) {
      setRefreshMessage(`Refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSettingChange(
    key: keyof AppSettings,
    value: string | boolean,
  ): Promise<void> {
    const bridge = window.moneyOS;
    const next = { ...settings, [key]: value } as AppSettings;
    setSettings(next);
    if (key === 'country' && typeof value === 'string') {
      setFilter((prev) => {
        const updated = { ...prev };
        if (value) {
          updated.preferredCountry = value;
        } else {
          delete updated.preferredCountry;
        }
        return updated;
      });
    }
    if (!bridge) {
      return;
    }
    try {
      setSettings(await bridge.setSettings({ [key]: value } as Partial<AppSettings>));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleToggleSource(id: string, enabled: boolean): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    try {
      setScraperSources(await bridge.setSourceEnabled(id, enabled));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDismissDuplicate(fingerprint: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    try {
      setPossibleDuplicates(await bridge.dismissPossibleDuplicate(fingerprint));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddCandidate(candidate: ContentCandidate): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) {
      return;
    }
    try {
      const result = await bridge.createContentCandidate(candidate);
      if (result.inserted > 0 || result.duplicates > 0) {
        setAddedCandidateKeys((prev) =>
          prev.includes(candidate.key) ? prev : [...prev, candidate.key],
        );
      }
      await reload();
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleCreateMarketplaceItem(input: CreateMarketplaceItemPayload): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.createMarketplaceItem(input);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleUpdateMarketplaceStatus(
    id: string,
    status: MarketplaceStatus,
  ): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.updateMarketplaceStatus(id, status);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleUpdateMarketplacePrices(
    id: string,
    patch: UpdateMarketplacePricesPayload,
  ): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.updateMarketplacePrices(id, patch);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDeleteMarketplaceItem(id: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.deleteMarketplaceItem(id);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleImportComps(): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      const result = await bridge.importSoldComps();
      setMarketplaceMessage(
        result.cancelled
          ? 'Comp import cancelled.'
          : `Comps: parsed ${result.parsed}, skipped ${result.skipped}, ` +
              `matched ${result.matched.length} watch(es), ${result.unmatched} unmatched.`,
      );
      await loadSources();
    } catch (err) {
      setMarketplaceMessage(
        `Comp import failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async function handleAddMarketWatch(symbol: string, kind: MarketWatchKind): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      setMarketWatches(await bridge.addMarketWatch({ symbol, kind }));
      setMarketMessage(`Watching ${symbol.toUpperCase()} (${kind}).`);
    } catch (err) {
      setMarketMessage(`Add failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleRemoveMarketWatch(id: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.removeMarketWatch(id);
      await loadSources();
    } catch (err) {
      setMarketMessage(`Remove failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleRefreshMarket(): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge || marketRefreshing) return;
    setMarketRefreshing(true);
    try {
      const result = await bridge.refreshMarketData();
      setMarketMessage(
        `Recorded ${result.recorded} snapshot(s).` +
          (result.errors.length > 0 ? ` Errors: ${result.errors.join('; ')}` : ''),
      );
      await loadSources();
    } catch (err) {
      setMarketMessage(
        `Market refresh failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setMarketRefreshing(false);
    }
  }

  async function handleAddPosition(
    watchId: string,
    quantity: number,
    avgCost: number,
  ): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      setPositions(await bridge.addPaperPosition({ watchId, quantity, avgCost }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRemovePosition(id: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.removePaperPosition(id);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddDividend(input: {
    symbol: string;
    exDate: string;
    payDate: string;
    amountPerShare: number;
  }): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      setDividends(await bridge.addDividend(input));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddIncome(input: AddIncomePayload): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.addIncome(input);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDeleteIncome(id: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.deleteIncome(id);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRecordIncome(opportunityId: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      await bridge.recordIncomeFromOpportunity(opportunityId);
      await loadSources();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSelectGraphNode(nodeId: string): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      setGraphDetail(await bridge.getGraphEntity(nodeId));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAsk(question: string): Promise<AssistantAnswer> {
    const bridge = window.moneyOS;
    if (!bridge) {
      throw new Error('Assistant bridge unavailable');
    }
    return bridge.askAssistant(question);
  }

  async function handleAskLlm(question: string): Promise<AssistantAnswer> {
    const bridge = window.moneyOS;
    if (!bridge) {
      throw new Error('Assistant bridge unavailable');
    }
    return bridge.askAssistantLlm(question);
  }

  async function handleToggleLlm(enabled: boolean): Promise<void> {
    await handleSettingChange('llmEnabled', enabled);
    await loadSources();
  }

  async function handleExportBackup(): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      const result = await bridge.exportDatabaseBackup();
      setDataMessage(
        result.cancelled ? 'Backup cancelled.' : `Database backup saved to ${result.path}`,
      );
    } catch (err) {
      setDataMessage(`Backup failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleExportJson(): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      const result = await bridge.exportOpportunitiesJson();
      setDataMessage(
        result.cancelled
          ? 'Export cancelled.'
          : `Exported ${result.exported ?? 0} opportunities to ${result.path}`,
      );
    } catch (err) {
      setDataMessage(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleImportJson(): Promise<void> {
    const bridge = window.moneyOS;
    if (!bridge) return;
    try {
      const result = await bridge.importOpportunitiesJson();
      if (result.cancelled) {
        setDataMessage('Import cancelled.');
        return;
      }
      setDataMessage(
        `Imported: inserted ${result.inserted ?? 0}, duplicates ${result.duplicates ?? 0}, ` +
          `failures ${result.failures?.length ?? 0}.`,
      );
      await reload();
    } catch (err) {
      setDataMessage(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const completedItems = useMemo(
    () => recentlyAdded(allItems.filter((o) => o.status === 'completed')),
    [allItems],
  );

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.title}>Money OS</h1>
        <p className={styles.subtitle}>
          Sprint 16 — content opportunities join the dashboard. Best score first; you drive every
          application.
        </p>
      </header>

      <section className={styles.card} aria-label="App status">
        <h2 className={styles.cardTitle}>Status</h2>
        <DbStatusLine status={status} />
        {error ? <p>Opportunity load failed: {error}</p> : null}
        {actionError ? <p>Status update failed: {actionError}</p> : null}
        <button
          type="button"
          className={styles.refreshButton}
          onClick={handleRefresh}
          disabled={status.state !== 'ready' || refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Refresh government notices'}
        </button>
        {refreshMessage ? <p role="status">{refreshMessage}</p> : null}
      </section>

      <SettingsPanel
        settings={settings}
        onChange={handleSettingChange}
        onExportBackup={handleExportBackup}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        dataMessage={dataMessage}
        disabled={status.state !== 'ready'}
      />

      <SourcesPanel
        sources={scraperSources}
        schedulerLine={schedulerLine}
        onToggleSource={handleToggleSource}
        disabled={status.state !== 'ready'}
      />

      <section className={styles.statsGrid} aria-label="Statistics">
        <div className={styles.stat}>
          <span className={styles.statValue}>{stats.open}</span>
          <span className={styles.statLabel}>Open</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{stats.completed}</span>
          <span className={styles.statLabel}>Completed</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{stats.scored}</span>
          <span className={styles.statLabel}>Scored</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>
            {formatReward({ reward: stats.potentialReward, rewardType: 'cash' }, settings.currency)}
          </span>
          <span className={styles.statLabel}>Open rewards (stated caps)</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{stats.expiringSoon}</span>
          <span className={styles.statLabel}>Expiring ≤7 days</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>
            {stats.avgHourlyValue > 0
              ? `${formatMoneyAmount(stats.avgHourlyValue, settings.currency)}/hr`
              : '—'}
          </span>
          <span className={styles.statLabel}>Avg est. hourly</span>
        </div>
      </section>

      <AnalyticsPanel summary={analyticsSummary} currency={settings.currency} />

      <RecommendationsPanel
        summary={recommendationsSummary}
        possibleDuplicates={possibleDuplicates}
        onSelect={(o) => setSelectedId(o.id)}
        onDismissDuplicate={handleDismissDuplicate}
        selectedId={selectedId}
        currency={settings.currency}
        disabled={status.state !== 'ready'}
      />

      <TrendsPanel
        summary={trendsSummary}
        addedKeys={addedCandidateKeys}
        onAddCandidate={handleAddCandidate}
        disabled={status.state !== 'ready'}
      />

      <MarketplacePanel
        items={marketplaceItems}
        currency={settings.currency}
        disabled={status.state !== 'ready'}
        onCreate={handleCreateMarketplaceItem}
        onUpdateStatus={handleUpdateMarketplaceStatus}
        onUpdatePrices={handleUpdateMarketplacePrices}
        onDelete={handleDeleteMarketplaceItem}
        onImportComps={handleImportComps}
        importMessage={marketplaceMessage}
      />

      <MarketPanel
        watches={marketWatches}
        message={marketMessage}
        refreshing={marketRefreshing}
        disabled={status.state !== 'ready'}
        onAdd={handleAddMarketWatch}
        onRemove={handleRemoveMarketWatch}
        onRefresh={handleRefreshMarket}
      />

      <PortfolioPanel
        positions={positions}
        dividends={dividends}
        watches={marketWatches}
        currency={settings.currency}
        disabled={status.state !== 'ready'}
        onAddPosition={handleAddPosition}
        onRemovePosition={handleRemovePosition}
        onAddDividend={handleAddDividend}
      />

      <IncomePanel
        entries={incomeEntries}
        currency={settings.currency}
        disabled={status.state !== 'ready'}
        onAdd={handleAddIncome}
        onDelete={handleDeleteIncome}
      />

      <KnowledgePanel
        graph={knowledgeGraph}
        detail={graphDetail}
        disabled={status.state !== 'ready'}
        onSelectNode={handleSelectGraphNode}
        onSelectOpportunity={(o) => setSelectedId(o.id)}
      />

      <LearningPanel />

      <AssistantPanel
        briefing={briefing}
        currency={settings.currency}
        disabled={status.state !== 'ready'}
        onAsk={handleAsk}
        onAskLlm={handleAskLlm}
        llmEnabled={settings.llmEnabled}
        llmModel={settings.llmModel}
        llmReachable={llmStatus?.reachable ?? null}
        onToggleLlm={handleToggleLlm}
        onSelect={(id) => setSelectedId(id)}
      />

      <FilterBar
        filter={filter}
        onChange={setFilter}
        categories={categories}
        sources={sources}
        sort={sort}
        onSortChange={setSort}
      />

      <div className={`${styles.workspace} ${selected ? styles.workspaceWithDetails : ''}`}>
        <div className={styles.mainColumn}>
          <div className={styles.sectionsGrid}>
            <Section
              title="Today's Best"
              items={topByScore(openItems, 5, settings.country || undefined)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Highest Reward"
              items={highestReward(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Quickest Money"
              items={quickestMoney(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Expiring Soon"
              items={expiringSoon(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Recently Added"
              items={recentlyAdded(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Completed"
              items={completedItems}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
            <Section
              title="Content Opportunities"
              items={contentOpportunities(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
              currency={settings.currency}
            />
          </div>

          <section aria-label="Opportunity feed">
            <h2 className={styles.feedTitle}>Opportunities ({sortedFeed.length} shown)</h2>
            {loading && sortedFeed.length === 0 ? (
              <p className={styles.empty}>Loading opportunities…</p>
            ) : sortedFeed.length === 0 ? (
              <p className={styles.empty}>No opportunities match the current filters.</p>
            ) : (
              <div className={styles.feedList}>
                {sortedFeed.map((opportunity) => (
                  <OpportunityCard
                    key={opportunity.id}
                    opportunity={opportunity}
                    onSelect={(o) => setSelectedId(o.id)}
                    onStatusChange={handleStatusChange}
                    selected={opportunity.id === selectedId}
                    currency={settings.currency}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {selected ? (
          <DetailsPanel
            opportunity={selected}
            onClose={() => setSelectedId(null)}
            onStatusChange={handleStatusChange}
            onProbabilityChange={handleProbabilityChange}
            onRecordIncome={handleRecordIncome}
            currency={settings.currency}
          />
        ) : null}
      </div>
    </main>
  );
}
