import type { Opportunity } from '../shared/opportunity';

/**
 * Payout-certainty priors by category (Sprint 10). These are rough,
 * documented starting points — not measured success rates. User-editable
 * per-item probability is Phase 3 personalization.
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
  other: 0.7,
};

export function probabilityForCategory(category: string): number {
  return CATEGORY_PROBABILITIES[category.trim().toLowerCase()] ?? 0.7;
}

export interface ScoreInput {
  reward: number;
  estimatedMinutes: number;
  difficulty: number;
  /** 0 = unspecified → v1 fallback (risk ignored). */
  risk?: number;
  category?: string;
}

/**
 * Scoring v2 (architecture.md Module 5):
 *   score = (reward × probability) / (time × difficulty × risk)
 * Returns null ("unscored") when reward/time/difficulty are
 * missing/zero/negative — never divide by zero, never rank a $0 reward.
 * When risk is unspecified (≤0/non-finite), falls back to the v1 formula
 * so older items keep ranking until sources provide risk.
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
  const probability = probabilityForCategory(input.category ?? '');
  return (reward * probability) / (estimatedMinutes * difficulty * risk);
}

/** Returns a copy of the opportunity with its computed v2 score (or null). */
export function withScore(opportunity: Opportunity): Opportunity {
  return {
    ...opportunity,
    score: scoreOpportunity(opportunity),
  };
}
