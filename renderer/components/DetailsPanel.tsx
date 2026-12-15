import type { Opportunity, OpportunityStatus } from '../../shared/opportunity';
import {
  formatDate,
  formatExpiration,
  formatLevel,
  formatMinutes,
  formatReward,
  formatScore,
} from '../lib/format';
import { StatusButtons } from './OpportunityCard';
import styles from './DetailsPanel.module.css';

interface DetailsPanelProps {
  opportunity: Opportunity;
  onClose: () => void;
  onStatusChange?: (id: string, status: OpportunityStatus) => void;
  currency?: string;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export default function DetailsPanel({
  opportunity,
  onClose,
  onStatusChange,
  currency = 'USD',
}: DetailsPanelProps) {
  return (
    <aside className={styles.panel} aria-label="Opportunity details">
      <div className={styles.headingRow}>
        <h2 className={styles.title}>{opportunity.title}</h2>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close details"
        >
          ×
        </button>
      </div>
      <p className={styles.description}>{opportunity.description || 'No description provided.'}</p>
      <dl className={styles.rows}>
        <Row
          label="Reward"
          value={`${formatReward(opportunity, currency)} (${opportunity.rewardType})`}
        />
        <Row label="Score" value={formatScore(opportunity.score)} />
        <Row label="Time required" value={formatMinutes(opportunity.estimatedMinutes)} />
        <Row label="Difficulty" value={formatLevel(opportunity.difficulty)} />
        <Row label="Risk" value={formatLevel(opportunity.risk)} />
        <Row label="Category" value={opportunity.category} />
        <Row label="Country" value={opportunity.country || 'Unknown'} />
        <Row label="Expiration" value={formatExpiration(opportunity.expiration)} />
        <Row label="Requirements" value={opportunity.requirements || '—'} />
        <Row label="Tags" value={opportunity.tags.length > 0 ? opportunity.tags.join(', ') : '—'} />
        <Row label="Source" value={opportunity.source} />
        <Row label="Status" value={opportunity.status} />
        <Row label="Found" value={formatDate(opportunity.createdAt)} />
        <Row label="Updated" value={formatDate(opportunity.updatedAt)} />
      </dl>
      {opportunity.url ? (
        <a className={styles.sourceLink} href={opportunity.url} target="_blank" rel="noreferrer">
          Open official page
        </a>
      ) : (
        <p className={styles.noLink}>No source link recorded.</p>
      )}
      {onStatusChange ? (
        <StatusButtons opportunity={opportunity} onStatusChange={onStatusChange} />
      ) : null}
    </aside>
  );
}
