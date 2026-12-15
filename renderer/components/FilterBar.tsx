import type { OpportunityFilter } from '../../shared/ipc';
import type { OpportunityStatus } from '../../shared/opportunity';
import type { DashboardSort } from '../lib/selectors';
import styles from './FilterBar.module.css';

interface FilterBarProps {
  filter: OpportunityFilter;
  onChange: (filter: OpportunityFilter) => void;
  categories: string[];
  sources: string[];
  sort: DashboardSort;
  onSortChange: (sort: DashboardSort) => void;
}

const STATUS_OPTIONS: { value: '' | OpportunityStatus; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'completed', label: 'Completed' },
  { value: 'ignored', label: 'Ignored' },
  { value: 'favorite', label: 'Favorites' },
];

function withOptionalString(
  filter: OpportunityFilter,
  key: 'keyword' | 'category' | 'source',
  value: string,
): OpportunityFilter {
  const next = { ...filter };
  if (value.trim() === '') {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

export default function FilterBar({
  filter,
  onChange,
  categories,
  sources,
  sort,
  onSortChange,
}: FilterBarProps) {
  const expiringValue =
    filter.expiringWithinDays === 7
      ? '7'
      : filter.expiringWithinDays === 30
        ? '30'
        : '';

  return (
    <form className={styles.bar} aria-label="Opportunity filters" onSubmit={(e) => e.preventDefault()}>
      <label className={styles.field}>
        <span>Search</span>
        <input
          type="search"
          value={filter.keyword ?? ''}
          placeholder="Title, description, tag…"
          onChange={(e) => onChange(withOptionalString(filter, 'keyword', e.target.value))}
        />
      </label>
      <label className={styles.field}>
        <span>Category</span>
        <select
          value={filter.category ?? ''}
          onChange={(e) => onChange(withOptionalString(filter, 'category', e.target.value))}
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span>Source</span>
        <select
          value={filter.source ?? ''}
          onChange={(e) => onChange(withOptionalString(filter, 'source', e.target.value))}
        >
          <option value="">All sources</option>
          {sources.map((source) => (
            <option key={source} value={source}>
              {source}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span>Status</span>
        <select
          value={filter.status ?? ''}
          onChange={(e) => {
            const next = { ...filter };
            const value = e.target.value as '' | OpportunityStatus;
            if (value === '') {
              delete next.status;
            } else {
              next.status = value;
            }
            onChange(next);
          }}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.label} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span>Expiring</span>
        <select
          value={expiringValue}
          onChange={(e) => {
            const next = { ...filter };
            if (e.target.value === '') {
              delete next.expiringWithinDays;
            } else {
              next.expiringWithinDays = Number(e.target.value);
            }
            onChange(next);
          }}
        >
          <option value="">Any time</option>
          <option value="7">Within 7 days</option>
          <option value="30">Within 30 days</option>
        </select>
      </label>
      <label className={styles.field}>
        <span>Min. reward ($)</span>
        <input
          type="number"
          min="0"
          value={filter.minReward ?? ''}
          onChange={(e) => {
            const next = { ...filter };
            const parsed = Number(e.target.value);
            if (e.target.value === '' || !Number.isFinite(parsed) || parsed < 0) {
              delete next.minReward;
            } else {
              next.minReward = parsed;
            }
            onChange(next);
          }}
        />
      </label>
      <label className={styles.field}>
        <span>Sort by</span>
        <select value={sort} onChange={(e) => onSortChange(e.target.value as DashboardSort)}>
          <option value="score">Best score</option>
          <option value="reward">Highest reward</option>
          <option value="quickest">Quickest</option>
          <option value="newest">Newest</option>
          <option value="expiring">Expiring soon</option>
        </select>
      </label>
      <button
        type="button"
        className={styles.clearButton}
        onClick={() => {
          onChange({ status: 'open' });
          onSortChange('score');
        }}
      >
        Clear filters
      </button>
    </form>
  );
}
