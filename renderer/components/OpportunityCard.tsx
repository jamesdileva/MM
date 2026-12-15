import type { Opportunity, OpportunityStatus } from '../../shared/opportunity';
import {
  formatExpiration,
  formatHourlyValue,
  formatLevel,
  formatMinutes,
  formatReward,
  formatScore,
} from '../lib/format';
import styles from './OpportunityCard.module.css';

interface OpportunityCardProps {
  opportunity: Opportunity;
  onSelect: (opportunity: Opportunity) => void;
  onStatusChange?: (id: string, status: OpportunityStatus) => void;
  selected?: boolean;
  currency?: string;
  reasons?: string[];
}

const STATUS_ACTIONS: { status: OpportunityStatus; label: string; hideWhen: OpportunityStatus }[] =
  [
    { status: 'completed', label: 'Completed', hideWhen: 'completed' },
    { status: 'ignored', label: 'Ignore', hideWhen: 'ignored' },
    { status: 'favorite', label: 'Favorite', hideWhen: 'favorite' },
    { status: 'open', label: 'Reopen', hideWhen: 'open' },
  ];

export function StatusButtons({
  opportunity,
  onStatusChange,
}: {
  opportunity: Opportunity;
  onStatusChange: (id: string, status: OpportunityStatus) => void;
}) {
  return (
    <div className={styles.actions}>
      {STATUS_ACTIONS.filter((action) => action.hideWhen !== opportunity.status).map((action) => (
        <button
          key={action.status}
          type="button"
          className={styles.actionButton}
          onClick={() => onStatusChange(opportunity.id, action.status)}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

export default function OpportunityCard({
  opportunity,
  onSelect,
  onStatusChange,
  selected = false,
  currency = 'USD',
  reasons,
}: OpportunityCardProps) {
  return (
    <article className={`${styles.card} ${selected ? styles.cardSelected : ''}`}>
      <button type="button" className={styles.titleButton} onClick={() => onSelect(opportunity)}>
        {opportunity.title}
      </button>
      <div className={styles.metaRow}>
        <span className={styles.reward}>{formatReward(opportunity, currency)}</span>
        <span className={styles.pill}>Score {formatScore(opportunity.score)}</span>
        <span className={styles.pill}>~{formatHourlyValue(opportunity, currency)}</span>
        <span className={styles.pill}>{opportunity.category}</span>
        <span className={styles.pill}>{opportunity.source}</span>
        <span className={styles.pill}>{opportunity.status}</span>
      </div>
      {reasons && reasons.length > 0 ? (
        <div className={styles.reasons}>
          {reasons.map((reason) => (
            <span key={reason} className={styles.reasonPill}>
              {reason}
            </span>
          ))}
        </div>
      ) : null}
      <dl className={styles.grid}>
        <div>
          <dt>Time</dt>
          <dd>{formatMinutes(opportunity.estimatedMinutes)}</dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>{formatLevel(opportunity.difficulty)}</dd>
        </div>
        <div>
          <dt>Risk</dt>
          <dd>{formatLevel(opportunity.risk)}</dd>
        </div>
        <div>
          <dt>Expiration</dt>
          <dd>{formatExpiration(opportunity.expiration)}</dd>
        </div>
      </dl>
      {onStatusChange ? (
        <StatusButtons opportunity={opportunity} onStatusChange={onStatusChange} />
      ) : null}
    </article>
  );
}
