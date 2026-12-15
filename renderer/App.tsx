import { useEffect, useState } from 'react';
import type { Opportunity } from '../shared/opportunity';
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

export default function App() {
  const [status, setStatus] = useState<DbStatus>({ state: 'loading' });
  const [opportunities, setOpportunities] = useState<Opportunity[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  useEffect(() => {
    const bridge = window.moneyOS;
    if (!bridge) {
      setStatus({ state: 'bridge-missing' });
      return;
    }
    let cancelled = false;
    bridge
      .pingDb()
      .then(async (result) => {
        if (cancelled) {
          return;
        }
        setStatus({ state: 'ready', schemaVersion: result.schemaVersion });
        const items = await bridge.listOpportunities();
        if (!cancelled) {
          setOpportunities(items);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setListError(message);
          setStatus({ state: 'error', message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      setOpportunities(await bridge.listOpportunities());
    } catch (err) {
      setRefreshMessage(
        `Refresh failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <main className={styles.shell}>
      <h1 className={styles.title}>Money OS</h1>
      <p className={styles.subtitle}>
        Sprint 3 — first live source (Federal Register) behind manual refresh.
      </p>
      <section className={styles.card} aria-label="App status">
        <h2 className={styles.cardTitle}>Status</h2>
        <DbStatusLine status={status} />
        {listError ? <p>Opportunity list failed: {listError}</p> : null}
        <button
          type="button"
          className={styles.refreshButton}
          onClick={handleRefresh}
          disabled={status.state !== 'ready' || refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Refresh government notices'}
        </button>
        {refreshMessage ? <p role="status">{refreshMessage}</p> : null}
        <p>Dashboard, search UI, and status actions land in Sprint 4. See sprint-roadmap.md.</p>
      </section>
      {opportunities ? (
        <section className={styles.card} aria-label="Opportunities">
          <h2 className={styles.cardTitle}>Opportunities ({opportunities.length} loaded)</h2>
          <ul className={styles.list}>
            {opportunities.map((opportunity) => (
              <li key={opportunity.id} className={styles.listItem}>
                <strong>{opportunity.title}</strong> — ${opportunity.reward} ·{' '}
                {opportunity.category} · {opportunity.source}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
