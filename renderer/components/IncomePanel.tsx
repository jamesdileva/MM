import { useMemo, useState, type FormEvent } from 'react';
import type { AddIncomePayload } from '../../shared/ipc';
import type { IncomeEntry } from '../../shared/income';
import { formatDate, formatMoneyAmount } from '../lib/format';
import styles from './IncomePanel.module.css';

interface IncomePanelProps {
  entries: IncomeEntry[];
  currency: string;
  disabled: boolean;
  onAdd: (input: AddIncomePayload) => void;
  onDelete: (id: string) => void;
}

export default function IncomePanel({
  entries,
  currency,
  disabled,
  onAdd,
  onDelete,
}: IncomePanelProps) {
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('');
  const [occurredAt, setOccurredAt] = useState('');

  const totals = useMemo(() => {
    const now = new Date();
    const thisMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    return {
      allTime: entries.reduce((sum, e) => sum + e.amount, 0),
      thisMonth: entries
        .filter((e) => e.occurredAt.slice(0, 7) === thisMonth)
        .reduce((sum, e) => sum + e.amount, 0),
    };
  }, [entries]);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    const parsed = Number(amount);
    if (label.trim() === '' || !Number.isFinite(parsed) || parsed <= 0) {
      return;
    }
    onAdd({
      amount: parsed,
      label: label.trim(),
      category: category.trim() || undefined,
      occurredAt: occurredAt === '' ? undefined : occurredAt,
    });
    setAmount('');
    setLabel('');
    setCategory('');
    setOccurredAt('');
  }

  return (
    <section className={styles.panel} aria-label="Income">
      <h2 className={styles.title}>Income</h2>
      <p className={styles.totals}>
        This month: {formatMoneyAmount(totals.thisMonth, currency)} · All time:{' '}
        {formatMoneyAmount(totals.allTime, currency)} ({entries.length} entries)
      </p>
      <form className={styles.form} aria-label="Add income" onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Amount ($)</span>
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
        <label className={styles.field}>
          <span>Label</span>
          <input
            value={label}
            disabled={disabled}
            placeholder="Survey payout, rebate…"
            onChange={(e) => setLabel(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Category</span>
          <input
            value={category}
            disabled={disabled}
            placeholder="Other"
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Date received</span>
          <input
            type="date"
            value={occurredAt}
            disabled={disabled}
            onChange={(e) => setOccurredAt(e.target.value)}
          />
        </label>
        <button type="submit" className={styles.addButton} disabled={disabled}>
          Add income
        </button>
      </form>
      {entries.length === 0 ? (
        <p className={styles.empty}>No income recorded yet.</p>
      ) : (
        <ul className={styles.list}>
          {entries.map((entry) => (
            <li key={entry.id} className={styles.row}>
              <span className={styles.label}>{entry.label}</span>
              <span>{formatMoneyAmount(entry.amount, currency)}</span>
              <span className={styles.meta}>
                {entry.category} · {formatDate(entry.occurredAt)}
              </span>
              <button
                type="button"
                className={styles.removeButton}
                disabled={disabled}
                onClick={() => onDelete(entry.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
