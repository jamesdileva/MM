import type { ScraperSourceStatus } from '../../shared/scraper';
import { formatDate } from '../lib/format';
import styles from './SourcesPanel.module.css';

interface SourcesPanelProps {
  sources: ScraperSourceStatus[];
  schedulerLine: string;
  onToggleSource: (id: string, enabled: boolean) => void;
  disabled: boolean;
}

function lastRunText(source: ScraperSourceStatus): string {
  if (source.lastRunAt === null) {
    return 'Never run';
  }
  const parts = [`Last run ${formatDate(source.lastRunAt)}`];
  if (source.lastInserted !== null) {
    parts.push(`+${source.lastInserted} new`);
  }
  if (source.lastError) {
    parts.push('last run failed');
  }
  return parts.join(' · ');
}

export default function SourcesPanel({
  sources,
  schedulerLine,
  onToggleSource,
  disabled,
}: SourcesPanelProps) {
  return (
    <section className={styles.panel} aria-label="Sources">
      <h2 className={styles.title}>Sources</h2>
      <p className={styles.schedulerLine}>{schedulerLine}</p>
      {sources.length === 0 ? (
        <p className={styles.empty}>No sources available.</p>
      ) : (
        <ul className={styles.list}>
          {sources.map((source) => (
            <li key={source.id} className={styles.row}>
              <label className={styles.nameLabel}>
                <input
                  type="checkbox"
                  checked={source.enabled}
                  disabled={disabled}
                  onChange={(e) => onToggleSource(source.id, e.target.checked)}
                />
                <span>{source.name}</span>
              </label>
              <span className={styles.lastRun} title={source.lastError ?? undefined}>
                {lastRunText(source)}
              </span>
              <a
                className={styles.homepage}
                href={source.homepageUrl}
                target="_blank"
                rel="noreferrer"
              >
                Visit
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
