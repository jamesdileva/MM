import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askAssistant, askAssistantWithLlm, buildTodayBriefing } from './assistant';
import { setSettings } from './settings';
import type { FetchLike } from './scrapers/http';
import { initializeDatabase } from './database';
import { addIncomeEntry } from './income';
import { addMarketWatch, recordSnapshots } from './marketData';
import { normalizeOpportunity, type RawOpportunityInput } from './normalize';
import { insertOpportunity, updateOpportunityStatus } from './opportunities';
import { addDividendEvent } from './portfolio';

const NOW = '2026-12-14T12:00:00.000Z';

function insertAt(db: Database.Database, raw: RawOpportunityInput, createdAt: string): string {
  const result = insertOpportunity(db, normalizeOpportunity(raw, { now: () => createdAt }));
  if (result.outcome !== 'inserted') {
    throw new Error('expected insert');
  }
  return result.id;
}

describe('local assistant', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-assistant-'));
    db = initializeDatabase(join(dir, 'test.db'));

    insertAt(
      db,
      {
        title: 'Quick cashback card',
        category: 'Cashback',
        reward: 100,
        estimatedMinutes: 20,
        difficulty: 2,
        risk: 1,
        expiration: '2026-12-17',
        source: 'seed',
      },
      '2026-12-13T00:00:00.000Z',
    );
    insertAt(
      db,
      {
        title: 'Slow bank bonus',
        category: 'Signup Bonus',
        reward: 300,
        estimatedMinutes: 120,
        difficulty: 3,
        risk: 2,
        source: 'seed',
      },
      '2026-12-01T00:00:00.000Z',
    );
    const doneId = insertAt(
      db,
      {
        title: 'Finished survey',
        category: 'Survey',
        reward: 10,
        estimatedMinutes: 10,
        difficulty: 1,
        source: 'manual',
      },
      '2026-12-10T00:00:00.000Z',
    );
    updateOpportunityStatus(db, doneId, 'completed', '2026-12-11T00:00:00.000Z');

    const btc = addMarketWatch(db, { symbol: 'BTC', kind: 'crypto' });
    recordSnapshots(db, [
      {
        symbol: 'BTC',
        kind: 'crypto',
        value: 50000,
        unit: 'USD',
        observedAt: '2026-12-14',
        source: 'coinbase-rates',
      },
    ]);
    void btc;

    addIncomeEntry(db, { amount: 25, label: 'Survey payout', occurredAt: '2026-12-05' }, NOW);
    addDividendEvent(db, {
      symbol: 'BTC',
      exDate: '2026-12-17',
      payDate: '2026-12-20',
      amountPerShare: 2.5,
    });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('help and empty questions', () => {
    expect(askAssistant(db, '', { now: NOW }).intent).toBe('help');
    expect(askAssistant(db, 'what can you do?', { now: NOW }).answer).toContain('expiring');
  });

  it('expiring intent lists ≤7d open items', () => {
    const answer = askAssistant(db, 'what is expiring this week?', { now: NOW });
    expect(answer.intent).toBe('expiring');
    expect(answer.results.map((r) => r.title)).toEqual(['Quick cashback card']);
  });

  it('best-in-category intent ranks by score', () => {
    const answer = askAssistant(db, 'best cashback right now', { now: NOW });
    expect(answer.intent).toBe('best-category');
    expect(answer.results[0].title).toBe('Quick cashback card');
    expect(answer.answer).toContain('2.25');
  });

  it('income and dividend intents use ledger/schedules', () => {
    expect(askAssistant(db, 'how much income this month?', { now: NOW }).answer).toContain(
      '$25.00',
    );
    const div = askAssistant(db, 'upcoming dividends', { now: NOW });
    expect(div.intent).toBe('dividends');
    expect(div.answer).toContain('2026-12-17');
  });

  it('watch intent resolves synonyms and latest snapshot', () => {
    const answer = askAssistant(db, 'what about bitcoin?', { now: NOW });
    expect(answer.intent).toBe('watch');
    expect(answer.answer).toContain('50000');
  });

  it('completed and keyword fallback intents', () => {
    const completed = askAssistant(db, 'what did I complete?', { now: NOW });
    expect(completed.answer).toContain('Finished survey');

    const search = askAssistant(db, 'bank bonus details please', { now: NOW });
    expect(search.results.map((r) => r.title)).toContain('Slow bank bonus');

    const none = askAssistant(db, 'zzzqqq nothing matches', { now: NOW });
    expect(none.answer).toContain('No open matches');
  });

  it('LLM disabled: zero model calls, deterministic fallback with warning', async () => {
    const fetchFn = vi.fn<FetchLike>(async () => {
      throw new Error('must not be called');
    });
    const answer = await askAssistantWithLlm(db, 'what is expiring?', {
      fetchFn,
      now: NOW,
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(answer.mode).toBe('fallback');
    expect(answer.warning).toContain('Local LLM is off');
    expect(answer.answer).toContain('expire within 7 days');
  });

  it('LLM enabled: local model answer with deterministic refs on success', async () => {
    setSettings(db, { llmEnabled: true, llmModel: 'llama3.1:8b' });
    const fetchFn: FetchLike = async () =>
      ({
        status: 200,
        headers: { get: () => null },
        text: async () =>
          JSON.stringify({
            message: { content: 'Best now: Quick cashback card — high score and expires soon.' },
          }),
      }) as Awaited<ReturnType<FetchLike>>;
    const answer = await askAssistantWithLlm(db, 'show best offers', { fetchFn, now: NOW });
    expect(answer.mode).toBe('llm');
    expect(answer.model).toBe('llama3.1:8b');
    expect(answer.answer).toContain('Quick cashback card');
    expect(answer.results.length).toBeGreaterThan(0);
  });

  it('LLM failure falls back deterministically with warning', async () => {
    setSettings(db, { llmEnabled: true });
    const fetchFn: FetchLike = async () =>
      ({
        status: 500,
        headers: { get: () => null },
        text: async () => 'server boom',
      }) as Awaited<ReturnType<FetchLike>>;
    const answer = await askAssistantWithLlm(db, 'what is expiring?', { fetchFn, now: NOW });
    expect(answer.mode).toBe('fallback');
    expect(answer.warning).toContain('HTTP 500');
    expect(answer.answer).toContain('expire within 7 days');
  });

  it('briefing aggregates freshness, expiry, top rec, and income', () => {
    const briefing = buildTodayBriefing(db, { now: NOW });
    expect(briefing.newLast7Days).toBeGreaterThanOrEqual(1);
    expect(briefing.expiringSoon7Days).toBe(1);
    expect(briefing.topRecommendationTitle).toBeTruthy();
    expect(briefing.incomeThisMonth).toBe(25);
  });
});
