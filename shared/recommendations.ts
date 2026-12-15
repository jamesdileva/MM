import type { Opportunity } from './opportunity';

export interface Recommendation {
  opportunity: Opportunity;
  reasons: string[];
}

export interface CategoryTrend {
  category: string;
  last7Days: number;
  prior7Days: number;
  delta: number;
}

export interface RecommendationsSummary {
  recommendations: Recommendation[];
  trends: CategoryTrend[];
}

export interface PossibleDuplicatePair {
  fingerprint: string;
  firstId: string;
  firstTitle: string;
  secondId: string;
  secondTitle: string;
  similarity: number;
}
