import type { Opportunity } from '../shared/opportunity';

/**
 * Scoring v1 (architecture.md Module 5):
 *   score = reward / (estimatedMinutes × difficulty)
 * Returns null ("unscored") whenever any input is missing/zero/negative —
 * never divide by zero, never rank a $0 reward. `0` means unspecified
 * (see normalize.ts); risk/probability enter in v2.
 */
export function scoreOpportunity(input: {
  reward: number;
  estimatedMinutes: number;
  difficulty: number;
}): number | null {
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
  return reward / (estimatedMinutes * difficulty);
}

/** Returns a copy of the opportunity with its computed v1 score (or null). */
export function withScore(opportunity: Opportunity): Opportunity {
  return {
    ...opportunity,
    score: scoreOpportunity(opportunity),
  };
}
