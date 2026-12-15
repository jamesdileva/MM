/** Historical analytics summary shared by backend service and renderer. */

export interface CategoryInsight {
  category: string;
  total: number;
  open: number;
  completed: number;
  /** completed / total in category (0 when empty). */
  completionRate: number;
  rewardSum: number;
  avgScore: number | null;
  avgHourlyValue: number | null;
}

export interface SourceInsight {
  source: string;
  total: number;
  open: number;
  completed: number;
}

export interface WeekBucket {
  /** Monday (UTC) date, YYYY-MM-DD. */
  weekStart: string;
  count: number;
}

export interface ExpiringItem {
  opportunityId: string;
  title: string;
  expiration: string;
  daysUntil: number;
}

export interface AnalyticsSummary {
  total: number;
  open: number;
  completed: number;
  ignored: number;
  favorites: number;
  scored: number;
  /** Sum of stated rewards over open items (caps may overlap — see Sprint 11 relabel). */
  potentialReward: number;
  avgHourlyValue: number | null;
  /** completed / total (0 when empty). */
  completionRate: number;
  avgTimeToCompleteDays: number | null;
  addedLast7Days: number;
  addedPrior7Days: number;
  byCategory: CategoryInsight[];
  bySource: SourceInsight[];
  addedByWeek: WeekBucket[];
  expiringSoon: ExpiringItem[];
}

export function emptyAnalytics(): AnalyticsSummary {
  return {
    total: 0,
    open: 0,
    completed: 0,
    ignored: 0,
    favorites: 0,
    scored: 0,
    potentialReward: 0,
    avgHourlyValue: null,
    completionRate: 0,
    avgTimeToCompleteDays: null,
    addedLast7Days: 0,
    addedPrior7Days: 0,
    byCategory: [],
    bySource: [],
    addedByWeek: [],
    expiringSoon: [],
  };
}
