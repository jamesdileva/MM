import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  IncomeEntry,
  IncomeMonthBucket,
  IncomeSummary,
} from '../shared/income';
import { DEFAULT_SETTINGS } from '../shared/settings';
import { getOpportunityById } from './opportunities';

interface IncomeRow {
  id: string;
  amount: number;
  currency: string;
  label: string;
  category: string;
  opportunity_id: string | null;
  occurred_at: string;
  notes: string;
  created_at: string;
}

function rowToEntry(row: IncomeRow): IncomeEntry {
  return {
    id: row.id,
    amount: row.amount,
    currency: row.currency,
    label: row.label,
    category: row.category,
    opportunityId: row.opportunity_id,
    occurredAt: row.occurred_at,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function assertPositiveAmount(value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Invalid income amount: ${String(value)}`);
  }
}

function sanitizeCurrency(value: string | undefined): string {
  const upper = (value ?? DEFAULT_SETTINGS.currency).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) {
    throw new Error(`Invalid currency: ${String(value)}`);
  }
  return upper;
}

export interface AddIncomeInput {
  amount: number;
  label: string;
  category?: string;
  currency?: string;
  occurredAt?: string;
  notes?: string;
  opportunityId?: string | null;
}

export function addIncomeEntry(
  db: Database.Database,
  input: AddIncomeInput,
  createdAt: string = new Date().toISOString(),
): IncomeEntry {
  assertPositiveAmount(input.amount);
  const label = input.label.trim();
  if (label === '') {
    throw new Error('Income label is required');
  }
  const occurredAt = input.occurredAt?.trim() || createdAt;
  if (!Number.isFinite(Date.parse(occurredAt))) {
    throw new Error(`Invalid occurredAt: ${String(input.occurredAt)}`);
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO income_entries
       (id, amount, currency, label, category, opportunity_id, occurred_at, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    round2(input.amount),
    sanitizeCurrency(input.currency),
    label.slice(0, 200),
    (input.category?.trim() || 'Other').slice(0, 100),
    input.opportunityId ?? null,
    occurredAt,
    (input.notes ?? '').slice(0, 500),
    createdAt,
  );
  return getIncomeEntry(db, id) as IncomeEntry;
}

export function getIncomeEntry(
  db: Database.Database,
  id: string,
): IncomeEntry | undefined {
  const row = db.prepare('SELECT * FROM income_entries WHERE id = ?').get(id) as
    | IncomeRow
    | undefined;
  return row ? rowToEntry(row) : undefined;
}

export function listIncomeEntries(db: Database.Database): IncomeEntry[] {
  const rows = db
    .prepare('SELECT * FROM income_entries ORDER BY occurred_at DESC, rowid DESC')
    .all() as IncomeRow[];
  return rows.map(rowToEntry);
}

export function deleteIncomeEntry(db: Database.Database, id: string): boolean {
  return db.prepare('DELETE FROM income_entries WHERE id = ?').run(id).changes > 0;
}

/**
 * Records income from a completed opportunity at its stated reward
 * (user can pass the actual received amount). Zero-reward items are
 * rejected — nothing was earned.
 */
export function recordIncomeFromOpportunity(
  db: Database.Database,
  opportunityId: string,
  options: { amount?: number; occurredAt?: string; notes?: string } = {},
  createdAt: string = new Date().toISOString(),
): IncomeEntry {
  const opportunity = getOpportunityById(db, opportunityId);
  if (!opportunity) {
    throw new Error(`Opportunity not found: ${opportunityId}`);
  }
  const amount = options.amount ?? opportunity.reward;
  assertPositiveAmount(amount);
  return addIncomeEntry(
    db,
    {
      amount,
      label: opportunity.title,
      category: opportunity.category,
      occurredAt: options.occurredAt ?? createdAt,
      notes: options.notes ?? '',
      opportunityId: opportunity.id,
    },
    createdAt,
  );
}

export function getIncomeSummary(
  db: Database.Database,
  now: Date | string = new Date(),
): IncomeSummary {
  const entries = listIncomeEntries(db);
  const nowDate = now instanceof Date ? now : new Date(now);
  const thisMonthKey = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;

  const categoryMap = new Map<string, { category: string; total: number; count: number }>();
  const monthMap = new Map<string, IncomeMonthBucket>();

  for (const entry of entries) {
    const category = categoryMap.get(entry.category) ?? {
      category: entry.category,
      total: 0,
      count: 0,
    };
    category.total = round2(category.total + entry.amount);
    category.count += 1;
    categoryMap.set(entry.category, category);

    const month = entry.occurredAt.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) {
      const bucket = monthMap.get(month) ?? { month, total: 0, count: 0 };
      bucket.total = round2(bucket.total + entry.amount);
      bucket.count += 1;
      monthMap.set(month, bucket);
    }
  }

  const byMonth: IncomeMonthBucket[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - i, 1));
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    byMonth.push(monthMap.get(month) ?? { month, total: 0, count: 0 });
  }

  return {
    totalAllTime: round2(entries.reduce((sum, e) => sum + e.amount, 0)),
    totalThisMonth: round2(
      entries
        .filter((e) => e.occurredAt.slice(0, 7) === thisMonthKey)
        .reduce((sum, e) => sum + e.amount, 0),
    ),
    entryCount: entries.length,
    byCategory: [...categoryMap.values()].sort(
      (a, b) => b.total - a.total || a.category.localeCompare(b.category),
    ),
    byMonth,
  };
}
