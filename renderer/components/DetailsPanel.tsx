import type { Opportunity, OpportunityStatus } from '../../shared/opportunity';
import {
  formatDate,
  formatExpiration,
  formatHourlyValue,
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
  onProbabilityChange?: (id: string, probability: number | null) => void;
  onRecordIncome?: (id: string) => void;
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
  onProbabilityChange,
  onRecordIncome,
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
        <Row
          label="Probability"
          value={
            opportunity.probability === null
              ? 'Auto (category prior)'
              : `${Math.round(opportunity.probability * 100)}% (yours)`
          }
        />
        <Row label="Est. hourly value" value={formatHourlyValue(opportunity, currency)} />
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
      {onProbabilityChange ? (
        <label className={styles.probabilityField} htmlFor="details-probability">
          <span>Your probability</span>
          <select
            id="details-probability"
            value={opportunity.probability === null ? '' : String(opportunity.probability)}
            onChange={(e) =>
              onProbabilityChange(
                opportunity.id,
                e.target.value === '' ? null : Number(e.target.value),
              )
            }
          >
            <option value="">Auto (category prior)</option>
            <option value="0.25">25%</option>
            <option value="0.5">50%</option>
            <option value="0.75">75%</option>
            <option value="0.9">90%</option>
            <option value="1">100%</option>
          </select>
        </label>
      ) : null}
      {opportunity.url ? (
        <a className={styles.sourceLink} href={opportunity.url} target="_blank" rel="noreferrer">
          Open official page
        </a>
      ) : (
        <p className={styles.noLink}>No source link recorded.</p>
      )}
      {onRecordIncome && opportunity.status === 'completed' && opportunity.reward > 0 ? (
        <button
          type="button"
          className={styles.recordIncomeButton}
          onClick={() => onRecordIncome(opportunity.id)}
        >
          Record income ({formatReward(opportunity, currency)})
        </button>
      ) : null}
      {onStatusChange ? (
        <StatusButtons opportunity={opportunity} onStatusChange={onStatusChange} />
      ) : null}
    </aside>
  );
}
