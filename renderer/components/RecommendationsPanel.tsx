import type {
  PossibleDuplicatePair,
  RecommendationsSummary,
} from '../../shared/recommendations';
import type { Opportunity } from '../../shared/opportunity';
import OpportunityCard from './OpportunityCard';
import styles from './RecommendationsPanel.module.css';

interface RecommendationsPanelProps {
  summary: RecommendationsSummary | null;
  possibleDuplicates: PossibleDuplicatePair[];
  onSelect: (opportunity: Opportunity) => void;
  onDismissDuplicate: (fingerprint: string) => void;
  selectedId: string | null;
  currency: string;
  disabled: boolean;
}

export default function RecommendationsPanel({
  summary,
  possibleDuplicates,
  onSelect,
  onDismissDuplicate,
  selectedId,
  currency,
  disabled,
}: RecommendationsPanelProps) {
  const movers = (summary?.trends ?? []).filter((trend) => trend.delta !== 0).slice(0, 3);

  return (
    <section className={styles.panel} aria-label="Recommendations">
      <h2 className={styles.title}>Recommended for you</h2>
      {summary === null ? (
        <p className={styles.empty}>Loading recommendations…</p>
      ) : summary.recommendations.length === 0 ? (
        <p className={styles.empty}>No recommendations yet — refresh or complete an offer first.</p>
      ) : (
        <div className={styles.list}>
          {summary.recommendations.map((recommendation) => (
            <OpportunityCard
              key={recommendation.opportunity.id}
              opportunity={recommendation.opportunity}
              onSelect={onSelect}
              selected={recommendation.opportunity.id === selectedId}
              currency={currency}
              reasons={recommendation.reasons}
            />
          ))}
        </div>
      )}

      {movers.length > 0 ? (
        <ul className={styles.trends}>
          {movers.map((trend) => (
            <li key={trend.category}>
              <strong>{trend.category}</strong>{' '}
              {trend.delta > 0 ? `+${trend.delta}` : trend.delta} this week ({trend.last7Days}{' '}
              vs {trend.prior7Days})
            </li>
          ))}
        </ul>
      ) : null}

      {possibleDuplicates.length > 0 ? (
        <div className={styles.duplicates}>
          <h3 className={styles.subtitle}>Possible duplicates</h3>
          <ul className={styles.duplicateList}>
            {possibleDuplicates.map((pair) => (
              <li key={pair.fingerprint} className={styles.duplicateRow}>
                <span>
                  “{pair.firstTitle}” ≈ “{pair.secondTitle}” (
                  {Math.round(pair.similarity * 100)}% title match)
                </span>
                <button
                  type="button"
                  className={styles.dismissButton}
                  disabled={disabled}
                  onClick={() => onDismissDuplicate(pair.fingerprint)}
                >
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
