import type { AnalyticsSummary } from '../../shared/analytics';
import { formatMoneyAmount } from '../lib/format';
import styles from './AnalyticsPanel.module.css';

interface AnalyticsPanelProps {
  summary: AnalyticsSummary | null;
  currency: string;
}

export default function AnalyticsPanel({ summary, currency }: AnalyticsPanelProps) {
  if (summary === null) {
    return (
      <section className={styles.panel} aria-label="Analytics">
        <h2 className={styles.title}>Analytics</h2>
        <p className={styles.empty}>Loading analytics…</p>
      </section>
    );
  }

  const maxCategoryTotal = Math.max(1, ...summary.byCategory.map((c) => c.total));
  const maxWeekCount = Math.max(1, ...summary.addedByWeek.map((w) => w.count));

  return (
    <section className={styles.panel} aria-label="Analytics">
      <h2 className={styles.title}>Analytics</h2>
      <div className={styles.miniStats}>
        <div>
          <span className={styles.miniValue}>{Math.round(summary.completionRate * 100)}%</span>
          <span className={styles.miniLabel}>Completion rate</span>
        </div>
        <div>
          <span className={styles.miniValue}>
            {summary.avgTimeToCompleteDays === null
              ? '—'
              : `${summary.avgTimeToCompleteDays.toFixed(1)}d`}
          </span>
          <span className={styles.miniLabel}>Avg. time to complete</span>
        </div>
        <div>
          <span className={styles.miniValue}>
            {summary.addedLast7Days} vs {summary.addedPrior7Days}
          </span>
          <span className={styles.miniLabel}>Added (7d vs prior 7d)</span>
        </div>
      </div>

      {summary.byCategory.length === 0 ? (
        <p className={styles.empty}>No category data yet.</p>
      ) : (
        <ul className={styles.categoryList}>
          {summary.byCategory.map((category) => (
            <li key={category.category} className={styles.categoryRow}>
              <span className={styles.categoryName}>{category.category}</span>
              <span className={styles.barTrack}>
                <span
                  className={styles.barFill}
                  style={{ width: `${Math.round((category.total / maxCategoryTotal) * 100)}%` }}
                />
              </span>
              <span className={styles.categoryMeta}>
                {category.total} · {Math.round(category.completionRate * 100)}% done ·{' '}
                {category.avgHourlyValue === null
                  ? '—/hr'
                  : `${formatMoneyAmount(category.avgHourlyValue, currency)}/hr avg`}
              </span>
            </li>
          ))}
        </ul>
      )}

      {summary.addedByWeek.length > 0 ? (
        <div className={styles.weekBars} aria-label="Items added per week">
          {summary.addedByWeek.map((week) => (
            <div key={week.weekStart} className={styles.weekBar}>
              <span
                className={styles.weekFill}
                style={{
                  height: `${Math.max(8, Math.round((week.count / maxWeekCount) * 100))}%`,
                }}
              />
              <span className={styles.weekLabel}>{week.weekStart.slice(5)}</span>
              <span className={styles.weekCount}>{week.count}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
