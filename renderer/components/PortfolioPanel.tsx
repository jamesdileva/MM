import { useState, type FormEvent } from 'react';
import type {
  DividendEvent,
  MarketWatchWithLatest,
  PositionView,
} from '../../shared/market';
import { formatMoneyAmount } from '../lib/format';
import styles from './PortfolioPanel.module.css';

interface PortfolioPanelProps {
  positions: PositionView[];
  dividends: DividendEvent[];
  watches: MarketWatchWithLatest[];
  currency: string;
  disabled: boolean;
  onAddPosition: (watchId: string, quantity: number, avgCost: number) => void;
  onRemovePosition: (id: string) => void;
  onAddDividend: (input: {
    symbol: string;
    exDate: string;
    payDate: string;
    amountPerShare: number;
  }) => void;
}

function parsePositive(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseNonNegative(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export default function PortfolioPanel({
  positions,
  dividends,
  watches,
  currency,
  disabled,
  onAddPosition,
  onRemovePosition,
  onAddDividend,
}: PortfolioPanelProps) {
  const [watchId, setWatchId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [divSymbol, setDivSymbol] = useState('');
  const [exDate, setExDate] = useState('');
  const [payDate, setPayDate] = useState('');
  const [amount, setAmount] = useState('');

  const effectiveWatchId = watchId || watches[0]?.id || '';

  function submitPosition(event: FormEvent): void {
    event.preventDefault();
    const qty = parsePositive(quantity);
    const cost = parseNonNegative(avgCost);
    if (!effectiveWatchId || qty === undefined || cost === undefined) {
      return;
    }
    onAddPosition(effectiveWatchId, qty, cost);
    setQuantity('');
    setAvgCost('');
  }

  function submitDividend(event: FormEvent): void {
    event.preventDefault();
    const parsedAmount = parseNonNegative(amount);
    if (divSymbol.trim() === '' || exDate === '' || payDate === '' || parsedAmount === undefined) {
      return;
    }
    onAddDividend({
      symbol: divSymbol.trim().toUpperCase(),
      exDate,
      payDate,
      amountPerShare: parsedAmount,
    });
    setDivSymbol('');
    setExDate('');
    setPayDate('');
    setAmount('');
  }

  const totalValue = positions.reduce((sum, p) => sum + (p.currentValue ?? 0), 0);

  return (
    <section className={styles.panel} aria-label="Paper portfolio">
      <h2 className={styles.title}>Paper portfolio</h2>
      <p className={styles.note}>
        Simulated holdings valued from your latest snapshots — no broker connection, no advice.
      </p>

      <form className={styles.form} aria-label="Add paper position" onSubmit={submitPosition}>
        <label className={styles.field}>
          <span>Watch</span>
          <select
            value={effectiveWatchId}
            disabled={disabled || watches.length === 0}
            onChange={(e) => setWatchId(e.target.value)}
          >
            {watches.length === 0 ? <option value="">No watches yet</option> : null}
            {watches.map((watch) => (
              <option key={watch.id} value={watch.id}>
                {watch.symbol} ({watch.kind})
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Quantity</span>
          <input
            type="number"
            min="0"
            step="any"
            value={quantity}
            disabled={disabled}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Avg cost ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={avgCost}
            disabled={disabled}
            onChange={(e) => setAvgCost(e.target.value)}
            required
          />
        </label>
        <button type="submit" className={styles.addButton} disabled={disabled || watches.length === 0}>
          Add position
        </button>
      </form>

      {positions.length === 0 ? (
        <p className={styles.empty}>No paper positions yet.</p>
      ) : (
        <ul className={styles.list}>
          {positions.map((position) => (
            <li key={position.id} className={styles.row}>
              <span className={styles.symbol}>{position.symbol}</span>
              <span>
                {position.quantity} @ {formatMoneyAmount(position.avgCost, 'USD')}
              </span>
              <span>
                {position.currentValue === null
                  ? 'unpriced (cost only)'
                  : `${formatMoneyAmount(position.currentValue, 'USD')} (${position.gainPct === null ? '—' : `${position.gainPct >= 0 ? '+' : ''}${(position.gainPct * 100).toFixed(1)}%`})`}
              </span>
              <span>
                {position.allocationPct === null
                  ? ''
                  : `${Math.round(position.allocationPct * 100)}% of priced portfolio`}
              </span>
              <button
                type="button"
                className={styles.removeButton}
                disabled={disabled}
                onClick={() => onRemovePosition(position.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {totalValue > 0 ? (
        <p className={styles.total}>
          Priced portfolio: {formatMoneyAmount(totalValue, currency)}
        </p>
      ) : null}

      <form className={styles.form} aria-label="Add dividend" onSubmit={submitDividend}>
        <label className={styles.field}>
          <span>Dividend symbol</span>
          <input
            value={divSymbol}
            disabled={disabled}
            onChange={(e) => setDivSymbol(e.target.value.toUpperCase())}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Ex-date</span>
          <input
            type="date"
            value={exDate}
            disabled={disabled}
            onChange={(e) => setExDate(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Pay date</span>
          <input
            type="date"
            value={payDate}
            disabled={disabled}
            onChange={(e) => setPayDate(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Amount/share ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            disabled={disabled}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
        <button type="submit" className={styles.addButton} disabled={disabled}>
          Track dividend
        </button>
      </form>

      {dividends.length > 0 ? (
        <ul className={styles.list}>
          {dividends.map((dividend) => (
            <li key={dividend.id} className={styles.row}>
              <span className={styles.symbol}>{dividend.symbol}</span>
              <span>
                ex {dividend.exDate} · pay {dividend.payDate} · $
                {dividend.amountPerShare.toFixed(2)}/share
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
