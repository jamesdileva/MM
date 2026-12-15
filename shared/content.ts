/** Content-engine trend types shared by backend service and renderer. */

export interface TrendCluster {
  key: string;
  label: string;
  kind: 'tag' | 'token';
  itemCount: number;
  last7Days: number;
  prior7Days: number;
  delta: number;
}

export interface ContentCandidate {
  key: string;
  title: string;
  description: string;
  tags: string[];
  evidenceCount: number;
  delta: number;
}

export interface TrendsSummary {
  clusters: TrendCluster[];
  candidates: ContentCandidate[];
}
