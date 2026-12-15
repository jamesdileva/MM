import type { Opportunity } from './opportunity';

/**
 * Payout-certainty priors by category (Sprint 10). Rough documented
 * starting points — not measured success rates. A per-item probability
 * (Sprint 12) overrides the prior when set.
 */
const CATEGORY_PROBABILITIES: Record<string, number> = {
  'signup bonus': 0.85,
  cashback: 0.9,
  'reward program': 0.8,
  crypto: 0.5,
  airdrop: 0.4,
  government: 0.7,
  tax: 0.75,
  'class action': 0.45,
  refund: 0.6,
  survey: 0.65,
  referral: 0.7,
  marketplace: 0.7,
  coupon: 0.9,
  investment: 0.5,
  education: 0.7,
  software: 0.8,
  content: 0.6,
  other: 0.7,
};

export function probabilityForCategory(category: string): number {
  return CATEGORY_PROBABILITIES[category.trim().toLowerCase()] ?? 0.7;
}

/** User-set per-item probability wins over the category prior. */
export function resolveProbability(input: {
  category?: string;
  probability?: number | null;
}): number {
  const override = input.probability;
  if (
    override !== null &&
    override !== undefined &&
    Number.isFinite(override) &&
    override > 0 &&
    override <= 1
  ) {
    return override;
  }
  return probabilityForCategory(input.category ?? '');
}

export interface ScoreInput {
  reward: number;
  estimatedMinutes: number;
  difficulty: number;
  /** 0 = unspecified → v1 fallback (risk ignored). */
  risk?: number;
  category?: string;
  /** Per-item override; null/undefined = category prior. */
  probability?: number | null;
}

/**
 * Scoring v2 (architecture.md Module 5):
 *   score = (reward × probability) / (time × difficulty × risk)
 * Null ("unscored") when reward/time/difficulty missing/zero/negative.
 * Unspecified risk (≤0) falls back to v1 so legacy items keep ranking.
 */
export function scoreOpportunity(input: ScoreInput): number | null {
  const { reward, estimatedMinutes, difficulty } = input;
  if (!Number.isFinite(reward) || reward <= 0) {
    return null;
  }
  if (!Number.isFinite(estimatedMinutes) || estimatedMinutes <= 0) {
    return null;
  }
  if (!Number.isFinite(difficulty) || difficulty <= 0) {
    return null;
  }
  const risk = input.risk ?? 0;
  if (!Number.isFinite(risk) || risk <= 0) {
    return reward / (estimatedMinutes * difficulty);
  }
  const probability = resolveProbability(input);
  return (reward * probability) / (estimatedMinutes * difficulty * risk);
}

/** Expected $/hour: probability-weighted reward over estimated hours. */
export function expectedHourlyValue(
  input: Pick<ScoreInput, 'reward' | 'estimatedMinutes' | 'category' | 'probability'>,
): number | null {
  const { reward, estimatedMinutes } = input;
  if (!Number.isFinite(reward) || reward <= 0) {
    return null;
  }
  if (!Number.isFinite(estimatedMinutes) || estimatedMinutes <= 0) {
    return null;
  }
  return (reward * resolveProbability(input)) / (estimatedMinutes / 60);
}

/** Returns a copy of the opportunity with its computed v2 score (or null). */
export function withScore(opportunity: Opportunity): Opportunity {
  return {
    ...opportunity,
    score: scoreOpportunity(opportunity),
  };
}
