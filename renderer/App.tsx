import { useEffect, useMemo, useState } from 'react';
import type { OpportunityFilter } from '../shared/ipc';
import type { Opportunity, OpportunityStatus } from '../shared/opportunity';
import DetailsPanel from './components/DetailsPanel';
import FilterBar from './components/FilterBar';
import OpportunityCard from './components/OpportunityCard';
import { useOpportunities } from './hooks/useOpportunities';
import { formatReward } from './lib/format';
import {
  computeStats,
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
}: {
  title: string;
  items: Opportunity[];
  selectedId: string | null;
  onSelect: (opportunity: Opportunity) => void;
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

  const { feed, openItems, allItems, loading, error, reload } = useOpportunities(filter);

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
    } catch (err) {
      setRefreshMessage(`Refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setRefreshing(false);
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
          Sprint 4 — dashboard over the Opportunity Engine. Best score first; you drive every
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
            {formatReward({ reward: stats.potentialReward, rewardType: 'cash' })}
          </span>
          <span className={styles.statLabel}>Open reward potential</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{stats.expiringSoon}</span>
          <span className={styles.statLabel}>Expiring ≤7 days</span>
        </div>
      </section>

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
              items={topByScore(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
            />
            <Section
              title="Highest Reward"
              items={highestReward(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
            />
            <Section
              title="Quickest Money"
              items={quickestMoney(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
            />
            <Section
              title="Expiring Soon"
              items={expiringSoon(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
            />
            <Section
              title="Recently Added"
              items={recentlyAdded(openItems)}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
            />
            <Section
              title="Completed"
              items={completedItems}
              selectedId={selectedId}
              onSelect={(o) => setSelectedId(o.id)}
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
          />
        ) : null}
      </div>
    </main>
  );
}
