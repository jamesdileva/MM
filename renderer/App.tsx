import { useEffect, useState } from 'react';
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

  return (
    <main className={styles.shell}>
      <h1 className={styles.title}>Money OS</h1>
      <p className={styles.subtitle}>Sprint 0 scaffold — Electron + React + TypeScript + SQLite.</p>
      <section className={styles.card} aria-label="App status">
        <h2 className={styles.cardTitle}>Status</h2>
        <DbStatusLine status={status} />
        <p>Opportunities, scoring, and dashboard land in Sprints 1–4. See sprint-roadmap.md.</p>
      </section>
    </main>
  );
}
