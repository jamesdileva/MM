import type Database from 'better-sqlite3';
import {
  emptyAnalytics,
  type AnalyticsSummary,
  type CategoryInsight,
  type ExpiringItem,
  type SourceInsight,
  type WeekBucket,
} from '../shared/analytics';
import type { Opportunity } from '../shared/opportunity';
import { expectedHourlyValue, withScore } from './scoring';
import { listAllOpportunities, listStatusHistory } from './opportunities';

const DAY_MS = 24 * 60 * 60 * 1000;

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

function mondayUtcIso(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const shift = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - shift);
  return day.toISOString().slice(0, 10);
}

function parseTime(iso: string): number {
  return Date.parse(iso);
}

export function getAnalytics(
  db: Database.Database,
  options: { now?: Date | string } = {},
): AnalyticsSummary {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const nowMs = now.getTime();
  const items = listAllOpportunities(db).map(withScore);

  const summary = emptyAnalytics();
  summary.total = items.length;

  const categoryMap = new Map<
    string,
    CategoryInsight & { scoreValues: number[]; hourlyValues: number[] }
  >();
  const sourceMap = new Map<string, SourceInsight>();

  for (const item of items) {
    if (item.status === 'open') summary.open += 1;
    if (item.status === 'completed') summary.completed += 1;
    if (item.status === 'ignored') summary.ignored += 1;
    if (item.status === 'favorite') summary.favorites += 1;
    if (item.score !== null) summary.scored += 1;
    if (item.status === 'open') summary.potentialReward += item.reward;

    let category = categoryMap.get(item.category);
    if (!category) {
      category = {
        category: item.category,
        total: 0,
        open: 0,
        completed: 0,
        completionRate: 0,
        rewardSum: 0,
        avgScore: null,
        avgHourlyValue: null,
        scoreValues: [],
        hourlyValues: [],
      };
      categoryMap.set(item.category, category);
    }
    category.total += 1;
    if (item.status === 'open') category.open += 1;
    if (item.status === 'completed') category.completed += 1;
    category.rewardSum += item.reward;
    if (item.score !== null) category.scoreValues.push(item.score);
    const hourly = expectedHourlyValue(item);
    if (hourly !== null) category.hourlyValues.push(hourly);

    let source = sourceMap.get(item.source);
    if (!source) {
      source = { source: item.source, total: 0, open: 0, completed: 0 };
      sourceMap.set(item.source, source);
    }
    source.total += 1;
    if (item.status === 'open') source.open += 1;
    if (item.status === 'completed') source.completed += 1;
  }

  summary.completionRate = summary.total > 0 ? summary.completed / summary.total : 0;

  const openHourly = items
    .filter((o) => o.status === 'open')
    .map((o) => expectedHourlyValue(o))
    .filter((v): v is number => v !== null);
  summary.avgHourlyValue = mean(openHourly);

  summary.byCategory = [...categoryMap.values()]
    .map(({ scoreValues, hourlyValues, ...rest }) => ({
      ...rest,
      completionRate: rest.total > 0 ? rest.completed / rest.total : 0,
      avgScore: mean(scoreValues),
      avgHourlyValue: mean(hourlyValues),
    }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));

  summary.bySource = [...sourceMap.values()].sort(
    (a, b) => b.total - a.total || a.source.localeCompare(b.source),
  );

  // Freshness windows + weekly buckets from created_at.
  const createdTimes = items
    .map((o) => parseTime(o.createdAt))
    .filter((t) => Number.isFinite(t));
  summary.addedLast7Days = createdTimes.filter(
    (t) => t >= nowMs - 7 * DAY_MS && t <= nowMs,
  ).length;
  summary.addedPrior7Days = createdTimes.filter(
    (t) => t >= nowMs - 14 * DAY_MS && t < nowMs - 7 * DAY_MS,
  ).length;

  const currentMonday = mondayUtcIso(now);
  const buckets: WeekBucket[] = [];
  for (let i = 7; i >= 0; i -= 1) {
    const start = new Date(Date.parse(currentMonday) - i * 7 * DAY_MS);
    const startMs = start.getTime();
    const count = createdTimes.filter((t) => t >= startMs && t < startMs + 7 * DAY_MS).length;
    buckets.push({ weekStart: start.toISOString().slice(0, 10), count });
  }
  summary.addedByWeek = buckets;

  // Expiring pipeline (open, 0..7 days out).
  const expiring: ExpiringItem[] = [];
  for (const item of items) {
    if (item.status !== 'open' || item.expiration === null) {
      continue;
    }
    const expires = new Date(item.expiration);
    if (!Number.isFinite(expires.getTime())) {
      continue;
    }
    const utcDays =
      Math.floor(
        Date.UTC(expires.getUTCFullYear(), expires.getUTCMonth(), expires.getUTCDate()) / DAY_MS,
      ) -
      Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / DAY_MS);
    if (utcDays >= 0 && utcDays <= 7) {
      expiring.push({
        opportunityId: item.id,
        title: item.title,
        expiration: item.expiration,
        daysUntil: utcDays,
      });
    }
  }
  summary.expiringSoon = expiring
    .sort((a, b) => a.daysUntil - b.daysUntil || a.title.localeCompare(b.title))
    .slice(0, 10);

  // Mean days created→first completed transition, from status_history.
  const byId = new Map<string, Opportunity>(items.map((o) => [o.id, o]));
  const firstCompletion = new Map<string, string>();
  for (const entry of listStatusHistory(db)) {
    if (entry.toStatus === 'completed' && !firstCompletion.has(entry.opportunityId)) {
      firstCompletion.set(entry.opportunityId, entry.changedAt);
    }
  }
  const durations: number[] = [];
  for (const [id, changedAt] of firstCompletion) {
    const created = byId.get(id);
    if (!created) {
      continue;
    }
    const diff = (parseTime(changedAt) - parseTime(created.createdAt)) / DAY_MS;
    if (Number.isFinite(diff) && diff >= 0) {
      durations.push(diff);
    }
  }
  summary.avgTimeToCompleteDays = mean(durations);

  return summary;
}
