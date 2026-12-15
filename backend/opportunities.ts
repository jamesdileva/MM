import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { Opportunity, OpportunityStatus } from '../shared/opportunity';
import {
  computeDedupKeys,
  titleSimilarity,
  POSSIBLE_DUPLICATE_SIMILARITY,
  type NormalizedOpportunity,
} from './normalize';

interface OpportunityRow {
  id: string;
  title: string;
  description: string;
  category: string;
  reward: number;
  reward_type: string;
  estimated_minutes: number;
  difficulty: number;
  risk: number;
  country: string;
  requirements: string;
  expiration: string | null;
  url: string;
  source: string;
  tags: string;
  probability: number | null;
  score: number | null;
  status: OpportunityStatus;
  created_at: string;
  updated_at: string;
}

const COLUMNS = [
  'id',
  'title',
  'description',
  'category',
  'reward',
  'reward_type',
  'estimated_minutes',
  'difficulty',
  'risk',
  'country',
  'requirements',
  'expiration',
  'url',
  'source',
  'tags',
  'probability',
  'score',
  'status',
  'created_at',
  'updated_at',
].join(', ');

function parseTags(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map((t) => String(t)) : [];
  } catch {
    return [];
  }
}

function rowToOpportunity(row: OpportunityRow): Opportunity {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    reward: row.reward,
    rewardType: row.reward_type,
    estimatedMinutes: row.estimated_minutes,
    difficulty: row.difficulty,
    risk: row.risk,
    country: row.country,
    requirements: row.requirements,
    expiration: row.expiration,
    url: row.url,
    source: row.source,
    tags: parseTags(row.tags),
    probability: row.probability,
    score: row.score,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type InsertOutcome =
  { outcome: 'inserted'; id: string } | { outcome: 'duplicate'; existingId: string };

/**
 * URL-primary dedup (see migration v3): when a canonical URL exists it
 * alone decides identity — distinct documents legitimately share generic
 * titles. Source+title only dedups URL-less items.
 */
function findDuplicateId(
  db: Database.Database,
  keys: ReturnType<typeof computeDedupKeys>,
): string | undefined {
  if (keys.urlKey !== '') {
    const byUrl = db
      .prepare('SELECT id FROM opportunities WHERE dedup_url = ?')
      .get(keys.urlKey) as { id: string } | undefined;
    return byUrl?.id;
  }
  const byTitle = db
    .prepare('SELECT id FROM opportunities WHERE source_key = ? AND title_key = ?')
    .get(keys.sourceKey, keys.titleKey) as { id: string } | undefined;
  return byTitle?.id;
}

/**
 * Inserts a normalized opportunity unless a duplicate exists under
 * URL-primary dedup (canonical URL when present, else source+title).
 * The dedup_url unique index backstops the pre-check under races.
 */
export function insertOpportunity(
  db: Database.Database,
  opportunity: NormalizedOpportunity,
): InsertOutcome {
  const keys = computeDedupKeys(opportunity);
  const existingId = findDuplicateId(db, keys);
  if (existingId) {
    return { outcome: 'duplicate', existingId };
  }

  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO opportunities (${COLUMNS}, dedup_url, source_key, title_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      opportunity.title,
      opportunity.description,
      opportunity.category,
      opportunity.reward,
      opportunity.rewardType,
      opportunity.estimatedMinutes,
      opportunity.difficulty,
      opportunity.risk,
      opportunity.country,
      opportunity.requirements,
      opportunity.expiration,
      opportunity.url,
      opportunity.source,
      JSON.stringify(opportunity.tags),
      opportunity.probability,
      opportunity.score,
      opportunity.status,
      opportunity.createdAt,
      opportunity.updatedAt,
      keys.urlKey,
      keys.sourceKey,
      keys.titleKey,
    );
  } catch (err) {
    if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
      const racedId = findDuplicateId(db, keys);
      if (racedId) {
        return { outcome: 'duplicate', existingId: racedId };
      }
    }
    throw err;
  }
  db.prepare(
    'INSERT INTO status_history (opportunity_id, from_status, to_status, changed_at) VALUES (?, NULL, ?, ?)',
  ).run(id, opportunity.status, opportunity.createdAt);
  return { outcome: 'inserted', id };
}

export function getOpportunityById(db: Database.Database, id: string): Opportunity | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM opportunities WHERE id = ?`).get(id) as
    OpportunityRow | undefined;
  return row ? rowToOpportunity(row) : undefined;
}

export interface ListOpportunitiesOptions {
  status?: OpportunityStatus;
  limit?: number;
  offset?: number;
}

export function listOpportunities(
  db: Database.Database,
  options: ListOpportunitiesOptions = {},
): Opportunity[] {
  const limit = options.limit && options.limit > 0 ? Math.floor(options.limit) : 100;
  const offset = options.offset && options.offset > 0 ? Math.floor(options.offset) : 0;
  const rows = (
    options.status
      ? db
          .prepare(
            `SELECT ${COLUMNS} FROM opportunities WHERE status = ?
             ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
          )
          .all(options.status, limit, offset)
      : db
          .prepare(
            `SELECT ${COLUMNS} FROM opportunities
             ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
          )
          .all(limit, offset)
  ) as OpportunityRow[];
  return rows.map(rowToOpportunity);
}

export function countOpportunities(db: Database.Database): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM opportunities').get() as { n: number };
  return row.n;
}

/** Every opportunity (newest first). Engine operations load the full set. */
export function listAllOpportunities(db: Database.Database): Opportunity[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM opportunities ORDER BY created_at DESC, rowid DESC`)
    .all() as OpportunityRow[];
  return rows.map(rowToOpportunity);
}

/** Updates status + updated_at and records real transitions in status_history. */
export function updateOpportunityStatus(
  db: Database.Database,
  id: string,
  status: OpportunityStatus,
  updatedAt: string = new Date().toISOString(),
): Opportunity | undefined {
  const current = getOpportunityById(db, id);
  if (!current) {
    return undefined;
  }
  const apply = db.transaction(() => {
    db.prepare('UPDATE opportunities SET status = ?, updated_at = ? WHERE id = ?').run(
      status,
      updatedAt,
      id,
    );
    if (current.status !== status) {
      db.prepare(
        'INSERT INTO status_history (opportunity_id, from_status, to_status, changed_at) VALUES (?, ?, ?, ?)',
      ).run(id, current.status, status, updatedAt);
    }
  });
  apply();
  return getOpportunityById(db, id);
}

export interface StatusHistoryEntry {
  id: number;
  opportunityId: string;
  fromStatus: OpportunityStatus | null;
  toStatus: OpportunityStatus;
  changedAt: string;
}

export function listStatusHistory(
  db: Database.Database,
  opportunityId?: string,
): StatusHistoryEntry[] {
  const rows = (
    opportunityId
      ? db
          .prepare(
            'SELECT * FROM status_history WHERE opportunity_id = ? ORDER BY changed_at ASC, id ASC',
          )
          .all(opportunityId)
      : db.prepare('SELECT * FROM status_history ORDER BY changed_at ASC, id ASC').all()
  ) as {
    id: number;
    opportunity_id: string;
    from_status: OpportunityStatus | null;
    to_status: OpportunityStatus;
    changed_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    opportunityId: row.opportunity_id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    changedAt: row.changed_at,
  }));
}

/**
 * Persists a computed score snapshot. No-op (returns false) when the
 * stored score already equals the new one, so rescoring doesn't churn
 * updated_at on unchanged rows.
 */
export function updateOpportunityScore(
  db: Database.Database,
  id: string,
  score: number | null,
  updatedAt: string = new Date().toISOString(),
): boolean {
  const current = getOpportunityById(db, id);
  if (!current || Object.is(current.score, score)) {
    return false;
  }
  const result = db
    .prepare('UPDATE opportunities SET score = ?, updated_at = ? WHERE id = ?')
    .run(score, updatedAt, id);
  return result.changes > 0;
}

/**
 * Sets (or clears, with null) the per-item probability override.
 * Throws RangeError for values outside (0, 1]. Returns the updated
 * row, or undefined when the id is unknown.
 */
export function setOpportunityProbability(
  db: Database.Database,
  id: string,
  probability: number | null,
  updatedAt: string = new Date().toISOString(),
): Opportunity | undefined {
  if (
    probability !== null &&
    (!Number.isFinite(probability) || probability <= 0 || probability > 1)
  ) {
    throw new RangeError(`Invalid probability: ${String(probability)}`);
  }
  const result = db
    .prepare('UPDATE opportunities SET probability = ?, updated_at = ? WHERE id = ?')
    .run(probability, updatedAt, id);
  return result.changes > 0 ? getOpportunityById(db, id) : undefined;
}

export interface PossibleDuplicate {
  opportunity: Opportunity;
  similarity: number;
}

/**
 * Advisory fuzzy check (dedup v2): best same-source title match at or
 * above the similarity threshold, excluding the item itself. Never
 * blocks insertion — callers flag it for later review.
 */
export function findPossibleDuplicateByTitle(
  db: Database.Database,
  insertedId: string,
  source: string,
  title: string,
): PossibleDuplicate | null {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM opportunities WHERE source_key = ? AND id != ?`)
    .all(source.trim().toLowerCase(), insertedId) as OpportunityRow[];

  let best: PossibleDuplicate | null = null;
  for (const row of rows) {
    const similarity = titleSimilarity(title, row.title);
    if (similarity >= POSSIBLE_DUPLICATE_SIMILARITY && (!best || similarity > best.similarity)) {
      best = { opportunity: rowToOpportunity(row), similarity };
    }
  }
  return best;
}
