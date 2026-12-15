import type Database from 'better-sqlite3';
import type {
  ContentCandidate,
  TrendCluster,
  TrendsSummary,
} from '../shared/content';
import type { Opportunity } from '../shared/opportunity';
import { titleTokens } from './normalize';
import { listAllOpportunities } from './opportunities';
import { loadOpportunities, type LoadSummary } from './seed';

const DAY_MS = 24 * 60 * 60 * 1000;

export const GENERIC_TOKENS = new Set([
  'example',
  'sample',
  'offer',
  'opportunities',
  'opportunity',
  'content',
  'seed',
  'manual',
  'federal',
  'register',
  'treasury',
  'internal',
  'revenue',
  'service',
  'services',
  'newsroom',
  'specials',
]);

function tagTokens(item: Opportunity): Set<string> {
  const tokens = new Set<string>();
  for (const tag of item.tags) {
    for (const token of tag.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      if (token.length > 1 && !GENERIC_TOKENS.has(token)) {
        tokens.add(token);
      }
    }
  }
  return tokens;
}

function itemTokens(item: Opportunity): Set<string> {
  const tokens = new Set<string>([...titleTokens(item.title), ...tagTokens(item)]);
  for (const generic of GENERIC_TOKENS) {
    tokens.delete(generic);
  }
  return tokens;
}

interface ClusterAccumulator {
  key: string;
  kind: 'tag' | 'token';
  itemCount: number;
  last7Days: number;
  prior7Days: number;
}

/**
 * Clusters the local corpus by title token / tag with 7d-vs-prior-7d
 * velocity. Deterministic and explanations cite the counts directly.
 */
export function getTrendClusters(
  db: Database.Database,
  options: { now?: Date | string; limit?: number; minItems?: number } = {},
): TrendCluster[] {
  const now =
    options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const nowMs = now.getTime();
  const minItems = options.minItems ?? 3;
  const limit = options.limit && options.limit > 0 ? Math.floor(options.limit) : 10;

  const clusters = new Map<string, ClusterAccumulator>();
  for (const item of listAllOpportunities(db)) {
    if (item.status === 'ignored') {
      continue;
    }
    const created = Date.parse(item.createdAt);
    const inLast7 = Number.isFinite(created) && created >= nowMs - 7 * DAY_MS && created <= nowMs;
    const inPrior7 =
      Number.isFinite(created) && created >= nowMs - 14 * DAY_MS && created < nowMs - 7 * DAY_MS;
    const tags = tagTokens(item);

    for (const token of itemTokens(item)) {
      let cluster = clusters.get(token);
      if (!cluster) {
        cluster = {
          key: token,
          kind: tags.has(token) ? 'tag' : 'token',
          itemCount: 0,
          last7Days: 0,
          prior7Days: 0,
        };
        clusters.set(token, cluster);
      }
      if (tags.has(token)) {
        cluster.kind = 'tag';
      }
      cluster.itemCount += 1;
      if (inLast7) cluster.last7Days += 1;
      if (inPrior7) cluster.prior7Days += 1;
    }
  }

  return [...clusters.values()]
    .filter((c) => c.itemCount >= minItems)
    .map((c) => ({
      key: c.key,
      label: c.key,
      kind: c.kind,
      itemCount: c.itemCount,
      last7Days: c.last7Days,
      prior7Days: c.prior7Days,
      delta: c.last7Days - c.prior7Days,
    }))
    .sort(
      (a, b) =>
        b.delta - a.delta ||
        b.last7Days - a.last7Days ||
        b.itemCount - a.itemCount ||
        a.label.localeCompare(b.label),
    )
    .slice(0, limit);
}

function isRepresentedByContent(items: Opportunity[], cluster: TrendCluster): boolean {
  return items.some((item) => {
    if (item.category.toLowerCase() !== 'content' || item.status === 'ignored') {
      return false;
    }
    return itemTokens(item).has(cluster.key);
  });
}

export function generateContentCandidates(
  db: Database.Database,
  clusters: TrendCluster[],
): ContentCandidate[] {
  const items = listAllOpportunities(db);
  const candidates: ContentCandidate[] = [];

  for (const cluster of clusters.slice(0, 5)) {
    if (isRepresentedByContent(items, cluster)) {
      continue;
    }
    const label = cluster.label;
    candidates.push({
      key: cluster.key,
      title: `${label[0].toUpperCase()}${label.slice(1)}: what's new this week`,
      description:
        `${cluster.itemCount} tracked opportunities mention "${label}" ` +
        `(${cluster.last7Days} in the last 7 days vs ${cluster.prior7Days} prior). ` +
        `Draft angle: a sourced roundup linking official pages first.`,
      tags: ['content', 'trend', label],
      evidenceCount: cluster.itemCount,
      delta: cluster.delta,
    });
  }

  return candidates;
}

export function getTrendsSummary(
  db: Database.Database,
  options: { now?: Date | string } = {},
): TrendsSummary {
  const clusters = getTrendClusters(db, options);
  return { clusters, candidates: generateContentCandidates(db, clusters) };
}

export interface CreateContentCandidateInput {
  title: string;
  description: string;
  tags: string[];
}

/** Persists a user-confirmed candidate as a Content opportunity (deduped by the loader). */
export function createContentCandidate(
  db: Database.Database,
  candidate: CreateContentCandidateInput,
  options: { now?: () => string } = {},
): LoadSummary {
  return loadOpportunities(
    db,
    [
      {
        title: candidate.title,
        description: candidate.description,
        category: 'Content',
        reward: 0,
        rewardType: 'information',
        estimatedMinutes: 120,
        difficulty: 2,
        risk: 2,
        requirements: 'Draft starting point — replace with sourced outline before publishing',
        tags: candidate.tags,
      },
    ],
    { source: 'content-trends', now: options.now },
  );
}
