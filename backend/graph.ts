import type Database from 'better-sqlite3';
import type {
  GraphEdge,
  GraphNode,
  GraphNodeKind,
  GraphRelatedNode,
  KnowledgeGraph,
} from '../shared/graph';
import type { Opportunity } from '../shared/opportunity';
import { GENERIC_TOKENS } from './contentTrends';
import { listMarketWatches } from './marketData';
import { titleTokens } from './normalize';
import { listAllOpportunities } from './opportunities';
import { withScore } from './scoring';
import { watchKeywords } from './scrapers/watchNews';

const KINDS: GraphNodeKind[] = ['category', 'source', 'tag', 'symbol', 'token'];

interface Entity {
  id: string;
  kind: GraphNodeKind;
  label: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesWatch(item: Opportunity, keywords: string[]): boolean {
  const haystack = `${item.title} ${item.description} ${item.tags.join(' ')}`;
  return keywords.some((keyword) =>
    new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(haystack),
  );
}

function entitiesForItem(
  item: Opportunity,
  watches: ReturnType<typeof listMarketWatches>,
): Map<string, Entity> {
  const entities = new Map<string, Entity>();
  const add = (kind: GraphNodeKind, label: string): void => {
    const id = `${kind}:${label.toLowerCase()}`;
    if (!entities.has(id)) {
      entities.set(id, { id, kind, label });
    }
  };

  add('category', item.category);
  add('source', item.source);
  for (const tag of item.tags) {
    const label = tag.trim().toLowerCase();
    if (label && !GENERIC_TOKENS.has(label)) {
      add('tag', label);
    }
  }
  for (const watch of watches) {
    if (matchesWatch(item, watchKeywords(watch))) {
      add('symbol', watch.symbol);
    }
  }
  for (const token of titleTokens(item.title)) {
    if (!GENERIC_TOKENS.has(token)) {
      add('token', token);
    }
  }
  return entities;
}

/**
 * Deterministic knowledge graph over the local corpus: entity counts and
 * per-item co-occurrence edge weights. Ignored items are excluded.
 */
export function getKnowledgeGraph(
  db: Database.Database,
  options: { limit?: number } = {},
): KnowledgeGraph {
  const limit = options.limit && options.limit > 0 ? Math.floor(options.limit) : 40;
  const watches = listMarketWatches(db);
  const items = listAllOpportunities(db).filter((o) => o.status !== 'ignored');

  const counts = new Map<string, GraphNode>();
  const edgeWeights = new Map<string, GraphEdge>();

  for (const item of items) {
    const entities = [...entitiesForItem(item, watches).values()].sort((a, b) =>
      a.id.localeCompare(b.id),
    );
    for (const entity of entities) {
      const existing = counts.get(entity.id);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(entity.id, { ...entity, count: 1 });
      }
    }
    for (let i = 0; i < entities.length; i += 1) {
      for (let j = i + 1; j < entities.length; j += 1) {
        const key = `${entities[i].id}|||${entities[j].id}`;
        const existing = edgeWeights.get(key);
        if (existing) {
          existing.weight += 1;
        } else {
          edgeWeights.set(key, {
            source: entities[i].id,
            target: entities[j].id,
            weight: 1,
          });
        }
      }
    }
  }

  const allNodes = [...counts.values()];
  const byCount = (a: GraphNode, b: GraphNode): number =>
    b.count - a.count || a.label.localeCompare(b.label);
  const preferred = allNodes.filter((n) => n.kind === 'category' || n.kind === 'source');
  const symbols = allNodes.filter((n) => n.kind === 'symbol').sort(byCount);
  const tags = allNodes.filter((n) => n.kind === 'tag').sort(byCount).slice(0, 10);
  const tokens = allNodes.filter((n) => n.kind === 'token').sort(byCount);
  const nodes = [...preferred, ...symbols, ...tags, ...tokens].slice(0, limit);
  const selected = new Set(nodes.map((n) => n.id));

  const edges = [...edgeWeights.values()]
    .filter((e) => selected.has(e.source) && selected.has(e.target))
    .sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source))
    .slice(0, 100);

  return { nodes, edges };
}

export interface GraphEntityDetail {
  node: GraphNode;
  opportunities: Opportunity[];
  related: GraphRelatedNode[];
}

export function parseGraphNodeId(nodeId: string): { kind: GraphNodeKind; label: string } {
  const colon = nodeId.indexOf(':');
  const kind = colon > 0 ? nodeId.slice(0, colon) : '';
  const label = colon > 0 ? nodeId.slice(colon + 1) : '';
  if (!KINDS.includes(kind as GraphNodeKind) || label.trim() === '') {
    throw new Error(`Invalid graph node id: ${String(nodeId)}`);
  }
  return { kind: kind as GraphNodeKind, label };
}

export function getGraphEntityDetail(db: Database.Database, nodeId: string): GraphEntityDetail {
  const { kind, label } = parseGraphNodeId(nodeId);
  const watches = listMarketWatches(db);
  const items = listAllOpportunities(db)
    .map(withScore)
    .filter((o) => o.status !== 'ignored');

  const matched = items.filter((item) => {
    switch (kind) {
      case 'category':
        return item.category.toLowerCase() === label.toLowerCase();
      case 'source':
        return item.source.toLowerCase() === label.toLowerCase();
      case 'tag':
        return item.tags.some((t) => t.trim().toLowerCase() === label.toLowerCase());
      case 'symbol': {
        const watch = watches.find((w) => w.symbol.toUpperCase() === label.toUpperCase());
        return watch ? matchesWatch(item, watchKeywords(watch)) : false;
      }
      case 'token':
        return (
          titleTokens(item.title).has(label.toLowerCase()) ||
          item.tags.some((t) => t.trim().toLowerCase() === label.toLowerCase())
        );
    }
  });

  matched.sort((a, b) => {
    if (a.score === null && b.score !== null) return 1;
    if (a.score !== null && b.score === null) return -1;
    if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const relatedCounts = new Map<string, GraphRelatedNode>();
  for (const item of matched) {
    for (const entity of entitiesForItem(item, watches).values()) {
      if (entity.id === nodeId) {
        continue;
      }
      const existing = relatedCounts.get(entity.id);
      if (existing) {
        existing.count += 1;
      } else {
        relatedCounts.set(entity.id, { ...entity, count: 1 });
      }
    }
  }

  return {
    node: { id: nodeId, kind, label, count: matched.length },
    opportunities: matched.slice(0, 20),
    related: [...relatedCounts.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 10),
  };
}
