/**
 * The single Opportunity shape used by main, backend, and renderer.
 * Full schema + normalization land in Sprint 1 (see architecture.md Module 3).
 * Never redefine this elsewhere — import from here.
 */
export type OpportunityStatus = 'open' | 'completed' | 'ignored' | 'favorite';

export interface Opportunity {
  id: string;
  title: string;
  description: string;
  category: string;
  reward: number;
  rewardType: string;
  estimatedMinutes: number;
  difficulty: number;
  risk: number;
  country: string;
  requirements: string;
  expiration: string | null;
  url: string;
  source: string;
  tags: string[];
  /** Per-item payout probability override (0..1); null = category prior. */
  probability: number | null;
  score: number | null;
  status: OpportunityStatus;
  createdAt: string;
  updatedAt: string;
}
