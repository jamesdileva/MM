import type { Opportunity } from '../../shared/opportunity';
import { expectedHourlyValue } from '../../shared/scoring';

function formatCurrency(amount: number, currency = 'USD'): string {
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: 2,
    }).format(amount);
  }
}

export function formatReward(
  opportunity: Pick<Opportunity, 'reward' | 'rewardType'>,
  currency = 'USD',
): string {
  const type = opportunity.rewardType.trim().toLowerCase();
  if (type === 'information' || type === 'none') {
    return 'Info only';
  }
  if (!Number.isFinite(opportunity.reward) || opportunity.reward <= 0) {
    return 'Unknown';
  }
  if (type === 'points') {
    return `${opportunity.reward} pts`;
  }
  return formatCurrency(opportunity.reward, currency);
}

export function formatMoneyAmount(amount: number, currency = 'USD'): string {
  return formatCurrency(amount, currency);
}

export function formatHourlyValue(
  opportunity: Pick<Opportunity, 'reward' | 'estimatedMinutes' | 'category' | 'probability'>,
  currency = 'USD',
): string {
  const hourly = expectedHourlyValue(opportunity);
  return hourly === null ? '—' : `${formatCurrency(hourly, currency)}/hr`;
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 'Time unknown';
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function formatScore(score: number | null): string {
  return score === null || !Number.isFinite(score) ? '—' : score.toFixed(2);
}

export function formatLevel(value: number): string {
  return !Number.isFinite(value) || value <= 0 ? 'Unknown' : `${value}/5`;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000,
  );
}

/** Whole calendar days from `now` until expiration (negative = past), or null. */
export function daysUntilExpiration(
  expiration: string | null,
  now: Date | string = new Date(),
): number | null {
  if (expiration === null) {
    return null;
  }
  const expires = new Date(expiration);
  if (!Number.isFinite(expires.getTime())) {
    return null;
  }
  return utcDayNumber(expires) - utcDayNumber(toDate(now));
}

export function formatExpiration(
  expiration: string | null,
  now: Date | string = new Date(),
): string {
  const days = daysUntilExpiration(expiration, now);
  if (days === null || expiration === null) {
    return 'No expiration';
  }
  const datePart = expiration.slice(0, 10);
  if (days < 0) {
    return days === -1 ? `Expired 1d ago (${datePart})` : `Expired ${-days}d ago (${datePart})`;
  }
  if (days === 0) {
    return `Expires today (${datePart})`;
  }
  if (days === 1) {
    return `Expires tomorrow (${datePart})`;
  }
  return `Expires in ${days}d (${datePart})`;
}

export function formatDate(iso: string | null): string {
  if (!iso) {
    return 'Unknown';
  }
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? iso.slice(0, 10) : 'Unknown';
}
