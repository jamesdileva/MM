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

  return (
    <main className={styles.shell}>
      <h1 className={styles.title}>Money OS</h1>
      <p className={styles.subtitle}>
        Sprint 1 — opportunities, normalization, and seed data in SQLite.
      </p>
      <section className={styles.card} aria-label="App status">
        <h2 className={styles.cardTitle}>Status</h2>
        <DbStatusLine status={status} />
        {listError ? <p>Opportunity list failed: {listError}</p> : null}
        <p>Scoring, search, and dashboard land in Sprints 2–4. See sprint-roadmap.md.</p>
      </section>
      {opportunities ? (
        <section className={styles.card} aria-label="Opportunities">
          <h2 className={styles.cardTitle}>
            Opportunities ({opportunities.length} loaded)
          </h2>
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
