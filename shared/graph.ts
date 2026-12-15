/** Knowledge-graph types shared by backend service and renderer. */

import type { Opportunity } from './opportunity';

export type GraphNodeKind = 'category' | 'source' | 'tag' | 'symbol' | 'token';

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  count: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphRelatedNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  count: number;
}

export interface GraphEntityDetail {
  node: GraphNode;
  opportunities: Opportunity[];
  related: GraphRelatedNode[];
}
