import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LESSONS } from '../shared/lessons';
import { initializeDatabase } from './database';
import { getGraphEntityDetail, getKnowledgeGraph, parseGraphNodeId } from './graph';
import { addMarketWatch } from './marketData';
import { normalizeOpportunity } from './normalize';
import { insertOpportunity } from './opportunities';

const NOW = '2026-12-14T12:00:00.000Z';

function insert(
  db: Database.Database,
  raw: Record<string, unknown>,
  status = 'open',
): void {
  const result = insertOpportunity(
    db,
    normalizeOpportunity({ ...raw, status, source: raw.source ?? 'seed' }, { now: () => NOW }),
  );
  if (result.outcome !== 'inserted') {
    throw new Error('expected insert');
  }
}

describe('knowledge graph', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-graph-'));
    db = initializeDatabase(join(dir, 'test.db'));
    addMarketWatch(db, { symbol: 'BTC', kind: 'crypto' });
    insert(db, {
      title: 'Bitcoin rebates explained',
      category: 'Cashback',
      reward: 100,
      estimatedMinutes: 20,
      difficulty: 2,
      risk: 1,
      tags: ['rebates', 'crypto'],
    });
    insert(db, {
      title: 'More rebates for bitcoin holders',
      category: 'Cashback',
      reward: 50,
      estimatedMinutes: 10,
      difficulty: 1,
      risk: 1,
      tags: ['rebates'],
    });
    insert(
      db,
      {
        title: 'Ignored rebates draft',
        category: 'Cashback',
        reward: 5,
        estimatedMinutes: 5,
        difficulty: 1,
        tags: ['rebates'],
      },
      'ignored',
    );
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('builds entity counts and co-occurrence edges, excluding ignored items', () => {
    const graph = getKnowledgeGraph(db);
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    expect(byId.get('category:cashback')?.count).toBe(2);
    expect(byId.get('tag:rebates')?.count).toBe(2);
    expect(byId.get('symbol:btc')?.count).toBe(2);
    expect(byId.get('token:bitcoin')?.count).toBe(2);

    const edge = graph.edges.find(
      (e) =>
        (e.source === 'category:cashback' && e.target === 'tag:rebates') ||
        (e.source === 'tag:rebates' && e.target === 'category:cashback'),
    );
    expect(edge?.weight).toBe(2);
  });

  it('detail returns matched opportunities and related entities', () => {
    const detail = getGraphEntityDetail(db, 'tag:rebates');
    expect(detail.node.count).toBe(2);
    expect(detail.opportunities.map((o) => o.title)).toContain('Bitcoin rebates explained');
    expect(detail.related.map((r) => r.id)).toContain('category:cashback');
    expect(detail.related.map((r) => r.id)).toContain('symbol:btc');
  });

  it('validates node ids and handles empty DBs', () => {
    expect(() => parseGraphNodeId('nope')).toThrow(/Invalid graph node id/);
    expect(() => getGraphEntityDetail(db, 'bogus:x')).toThrow(/Invalid graph node id/);

    const empty = initializeDatabase(join(dir, 'empty.db'));
    try {
      expect(getKnowledgeGraph(empty)).toEqual({ nodes: [], edges: [] });
      const detail = getGraphEntityDetail(empty, 'category:Cashback');
      expect(detail.opportunities).toEqual([]);
      expect(detail.node.count).toBe(0);
    } finally {
      empty.close();
    }
  });

  it('lessons have unique ids, titles, and body text', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lesson of LESSONS) {
      expect(lesson.title.length).toBeGreaterThan(0);
      expect(lesson.minutes).toBeGreaterThan(0);
      expect(lesson.body.length).toBeGreaterThanOrEqual(2);
    }
  });
});
