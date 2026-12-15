import { useState, type FormEvent } from 'react';
import type { MarketWatchKind, MarketWatchWithLatest } from '../../shared/market';
import { formatDate, formatMoneyAmount } from '../lib/format';
import styles from './MarketPanel.module.css';

interface MarketPanelProps {
  watches: MarketWatchWithLatest[];
  message: string | null;
  refreshing: boolean;
  disabled: boolean;
  onAdd: (symbol: string, kind: MarketWatchKind) => void;
  onRemove: (id: string) => void;
  onRefresh: () => void;
}

const KINDS: MarketWatchKind[] = ['series', 'crypto', 'stock'];

function formatLatest(watch: MarketWatchWithLatest): string {
  if (watch.latestValue === null) {
    return 'No data yet';
  }
  const value =
    watch.latestUnit === 'percent'
      ? `${watch.latestValue.toFixed(2)}%`
      : formatMoneyAmount(watch.latestValue, 'USD');
  return `${value} · ${formatDate(watch.latestObservedAt)}`;
}

export default function MarketPanel({
  watches,
  message,
  refreshing,
  disabled,
  onAdd,
  onRemove,
  onRefresh,
}: MarketPanelProps) {
  const [symbol, setSymbol] = useState('');
  const [kind, setKind] = useState<MarketWatchKind>('series');

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (symbol.trim() === '') {
      return;
    }
    onAdd(symbol.trim().toUpperCase(), kind);
    setSymbol('');
  }

  return (
    <section className={styles.panel} aria-label="Market watchlist">
      <div className={styles.headingRow}>
        <h2 className={styles.title}>Market watchlist</h2>
        <button
          type="button"
          className={styles.refreshButton}
          disabled={disabled || refreshing}
          onClick={onRefresh}
        >
          {refreshing ? 'Refreshing…' : 'Refresh market data'}
        </button>
      </div>
      <p className={styles.note}>
        Official no-key sources (Treasury yields, Coinbase rates, FRED series). Stock quotes
        need a data source — add the symbol and refresh reports it as unavailable rather than
        guessing.
      </p>
      <form className={styles.form} aria-label="Add market watch" onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Symbol</span>
          <input
            value={symbol}
            disabled={disabled}
            placeholder="BTC, UST10Y, DGS10…"
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Kind</span>
          <select
            value={kind}
            disabled={disabled}
            onChange={(e) => setKind(e.target.value as MarketWatchKind)}
          >
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={styles.addButton} disabled={disabled}>
          Add to watchlist
        </button>
      </form>
      {message ? (
        <p role="status" className={styles.message}>
          {message}
        </p>
      ) : null}
      {watches.length === 0 ? (
        <p className={styles.empty}>No watches yet.</p>
      ) : (
        <ul className={styles.list}>
          {watches.map((watch) => (
            <li key={watch.id} className={styles.row}>
              <div className={styles.rowMain}>
                <strong>{watch.label || watch.symbol}</strong>
                <span className={styles.pill}>{watch.symbol}</span>
                <span className={styles.pill}>{watch.kind}</span>
                <span className={styles.value}>{formatLatest(watch)}</span>
              </div>
              <button
                type="button"
                className={styles.removeButton}
                disabled={disabled}
                onClick={() => onRemove(watch.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
