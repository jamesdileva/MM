import type { ContentCandidate, TrendsSummary } from '../../shared/content';
import styles from './TrendsPanel.module.css';

interface TrendsPanelProps {
  summary: TrendsSummary | null;
  addedKeys: string[];
  onAddCandidate: (candidate: ContentCandidate) => void;
  disabled: boolean;
}

export default function TrendsPanel({
  summary,
  addedKeys,
  onAddCandidate,
  disabled,
}: TrendsPanelProps) {
  return (
    <section className={styles.panel} aria-label="Emerging topics">
      <h2 className={styles.title}>Emerging topics</h2>
      {summary === null ? (
        <p className={styles.empty}>Loading trends…</p>
      ) : (
        <>
          {summary.clusters.length > 0 ? (
            <ul className={styles.clusterList}>
              {summary.clusters.slice(0, 5).map((cluster) => (
                <li key={cluster.key} className={styles.clusterRow}>
                  <strong>{cluster.label}</strong>
                  <span>
                    {cluster.itemCount} items · {cluster.last7Days} this week vs{' '}
                    {cluster.prior7Days} prior
                    {cluster.delta !== 0
                      ? ` (${cluster.delta > 0 ? `+${cluster.delta}` : cluster.delta})`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No topic clusters yet — collect more opportunities first.</p>
          )}

          {summary.candidates.length > 0 ? (
            <div className={styles.candidates}>
              <h3 className={styles.subtitle}>Suggested content topics</h3>
              <ul className={styles.candidateList}>
                {summary.candidates.map((candidate) => {
                  const added = addedKeys.includes(candidate.key);
                  return (
                    <li key={candidate.key} className={styles.candidateRow}>
                      <div>
                        <strong>{candidate.title}</strong>
                        <p>{candidate.description}</p>
                      </div>
                      <button
                        type="button"
                        className={styles.addButton}
                        disabled={disabled || added}
                        onClick={() => onAddCandidate(candidate)}
                      >
                        {added ? 'Added' : 'Add topic'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
