import type Database from 'better-sqlite3';
import type { Opportunity } from '../shared/opportunity';
import { listAllOpportunities } from './opportunities';
import { listMarketplaceItems } from './marketplace';
import { selectDividendAlerts } from './portfolio';
import { withScore } from './scoring';
import { getSettings } from './settings';

export type AlertKind =
  | 'new-scored'
  | 'expiring-soon'
  | 'digest'
  | 'market-expiring'
  | 'market-stale'
  | 'dividend';

export interface AlertCandidate {
  kind: AlertKind;
  opportunityId: string;
  fingerprint: string;
  title: string;
  message: string;
}

export interface NotificationLogEntry extends AlertCandidate {
  id: number;
  createdAt: string;
}

export const EXPIRY_ALERT_DAYS = 7;

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000,
  );
}

export function daysUntil(expiration: string | null, now: Date | string): number | null {
  if (expiration === null) {
    return null;
  }
  const expires = new Date(expiration);
  const instant = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(expires.getTime()) || !Number.isFinite(instant.getTime())) {
    return null;
  }
  return utcDayNumber(expires) - utcDayNumber(instant);
}

function rewardText(opportunity: Opportunity): string {
  if (opportunity.rewardType === 'information' || opportunity.rewardType === 'none') {
    return 'Info only';
  }
  if (opportunity.reward <= 0) {
    return 'Reward unknown';
  }
  if (opportunity.rewardType === 'points') {
    return `${opportunity.reward} pts`;
  }
  return `$${opportunity.reward}`;
}

/**
 * Pure alert selection. `inserted` items are scored copies preferred;
 * callers may pass stored rows — scores are computed here either way.
 */
export function selectAlerts(
  inserted: Opportunity[],
  openItems: Opportunity[],
  options: { now?: Date | string; expiryDays?: number } = {},
): AlertCandidate[] {
  const now = options.now ?? new Date();
  const expiryDays = options.expiryDays ?? EXPIRY_ALERT_DAYS;
  const alerts: AlertCandidate[] = [];

  for (const raw of inserted) {
    const opportunity = withScore(raw);
    if (opportunity.status !== 'open' || opportunity.score === null) {
      continue;
    }
    alerts.push({
      kind: 'new-scored',
      opportunityId: opportunity.id,
      fingerprint: `new-scored:${opportunity.id}`,
      title: `New opportunity: ${opportunity.title}`,
      message:
        `${rewardText(opportunity)} · score ${opportunity.score.toFixed(2)} · ` +
        `${opportunity.category}`,
    });
  }

  for (const opportunity of openItems) {
    const days = daysUntil(opportunity.expiration, now);
    if (days === null || days < 0 || days > expiryDays) {
      continue;
    }
    const datePart = (opportunity.expiration as string).slice(0, 10);
    alerts.push({
      kind: 'expiring-soon',
      opportunityId: opportunity.id,
      fingerprint: `expiring-soon:${opportunity.id}:${datePart}`,
      title: `Expiring soon: ${opportunity.title}`,
      message: `Expires ${datePart} (in ${days}d) · ${rewardText(opportunity)}`,
    });
  }

  return alerts;
}

/**
 * Marketplace watch alerts: listing expiries within 7 days and watches
 * untouched for 14+ days. Fingerprints embed the expiry/updated marker,
 * so each distinct deadline/staleness episode fires once.
 */
export function selectMarketplaceAlerts(
  db: Database.Database,
  options: { now?: Date | string } = {},
): AlertCandidate[] {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const alerts: AlertCandidate[] = [];

  for (const item of listMarketplaceItems(db, { status: 'watching' })) {
    const days = daysUntil(item.expiresAt, now);
    if (days !== null && days >= 0 && days <= 7 && item.expiresAt !== null) {
      const datePart = item.expiresAt.slice(0, 10);
      alerts.push({
        kind: 'market-expiring',
        opportunityId: item.id,
        fingerprint: `market-expiring:${item.id}:${datePart}`,
        title: `Watch expiring: ${item.title}`,
        message: `Expires ${datePart} (in ${days}d) · ask $${item.askingPrice}`,
      });
    }

    const updatedMs = Date.parse(item.updatedAt);
    if (Number.isFinite(updatedMs)) {
      const staleDays = Math.floor((now.getTime() - updatedMs) / (24 * 60 * 60 * 1000));
      if (staleDays >= 14) {
        alerts.push({
          kind: 'market-stale',
          opportunityId: item.id,
          fingerprint: `market-stale:${item.id}:${item.updatedAt}`,
          title: `Stale watch: ${item.title}`,
          message: `No price update in ${staleDays}d — revisit the listing`,
        });
      }
    }
  }

  return alerts;
}

/**
 * Claims candidates by inserting their fingerprints (unique). Returns only
 * the newly-claimed alerts — repeats of the same fingerprint never re-fire.
 */
export function claimAlerts(
  db: Database.Database,
  candidates: AlertCandidate[],
  createdAt: string = new Date().toISOString(),
): AlertCandidate[] {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO notifications_log
       (fingerprint, kind, opportunity_id, title, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const claimed: AlertCandidate[] = [];
  const claim = db.transaction(() => {
    for (const candidate of candidates) {
      const result = insert.run(
        candidate.fingerprint,
        candidate.kind,
        candidate.opportunityId,
        candidate.title,
        candidate.message,
        createdAt,
      );
      if (result.changes > 0) {
        claimed.push(candidate);
      }
    }
  });
  claim();
  return claimed;
}

export function listRecentNotifications(db: Database.Database, limit = 20): NotificationLogEntry[] {
  const safeLimit = limit > 0 ? Math.floor(limit) : 20;
  const rows = db
    .prepare(
      `SELECT id, fingerprint, kind, opportunity_id, title, message, created_at
       FROM notifications_log ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(safeLimit) as {
    id: number;
    fingerprint: string;
    kind: AlertKind;
    opportunity_id: string;
    title: string;
    message: string;
    created_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    opportunityId: row.opportunity_id,
    fingerprint: row.fingerprint,
    title: row.title,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export interface NotifyDeps {
  display: (alert: AlertCandidate) => void;
  now?: Date | string;
}

/**
 * Post-refresh notification pass: selects alerts from this run's scored
 * insertions + currently-open expiries, claims new fingerprints, and
 * displays each claimed alert once. Disabled in settings ⇒ claims
 * nothing (alerts remain eligible after re-enable).
 */
export function notifyAfterRun(
  db: Database.Database,
  inserted: Opportunity[],
  deps: NotifyDeps,
): AlertCandidate[] {
  if (!getSettings(db).notificationsEnabled) {
    return [];
  }
  const openItems = listAllOpportunities(db)
    .map(withScore)
    .filter((o) => o.status === 'open');
  const candidates = [
    ...selectAlerts(inserted, openItems, { now: deps.now }),
    ...selectMarketplaceAlerts(db, { now: deps.now }),
    ...selectDividendAlerts(db, { now: deps.now }),
  ];
  const claimed = claimAlerts(db, candidates);
  if (claimed.length > 3) {
    // Digest mode (Sprint 15): one summary toast instead of a burst.
    // Individual fingerprints are already claimed/logged above, so the
    // digest itself never re-fires for the same set.
    deps.display({
      kind: 'digest',
      opportunityId: '',
      fingerprint: `digest:${claimed.map((a) => a.fingerprint).join('|')}`,
      title: `${claimed.length} Money OS alerts`,
      message:
        claimed
          .slice(0, 3)
          .map((a) => a.title.replace(/^(New opportunity|Expiring soon): /, ''))
          .join(' · ') + ` +${claimed.length - 3} more`,
    });
  } else {
    for (const alert of claimed) {
      deps.display(alert);
    }
  }
  return claimed;
}
