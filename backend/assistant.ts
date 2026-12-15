import type Database from 'better-sqlite3';
import type { AssistantAnswer, TodayBriefing } from '../shared/assistant';
import type { Opportunity } from '../shared/opportunity';
import { getAnalytics } from './analytics';
import { getIncomeSummary } from './income';
import { listMarketWatches, listMarketWatchesWithLatest } from './marketData';
import { listAllOpportunities } from './opportunities';
import { listDividendEvents } from './portfolio';
import { getRecommendations } from './recommendations';
import { expectedHourlyValue, withScore } from './scoring';
import { watchKeywords } from './scrapers/watchNews';
import { searchOpportunities } from './engine';
import { getSettings } from './settings';
import { chatWithOllama, type OllamaClientOptions } from './ollama';

const DAY_MS = 24 * 60 * 60 * 1000;
const HELP_TEXT =
  'Try: "expiring this week", "best cashback", "income this month", ' +
  '"upcoming dividends", "what did I complete", or a watch symbol like "BTC".';

function utcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS,
  );
}

function daysUntil(expiration: string | null, now: Date): number | null {
  if (expiration === null) {
    return null;
  }
  const expires = new Date(expiration);
  if (!Number.isFinite(expires.getTime())) {
    return null;
  }
  return utcDayNumber(expires) - utcDayNumber(now);
}

function toRefs(items: Opportunity[]): AssistantAnswer['results'] {
  return items.slice(0, 5).map((o) => ({ id: o.id, title: o.title }));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function byScore(a: Opportunity, b: Opportunity): number {
  if (a.score === null && b.score !== null) return 1;
  if (a.score !== null && b.score === null) return -1;
  if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
  return b.reward - a.reward;
}

export function askAssistant(
  db: Database.Database,
  questionRaw: string,
  options: { now?: Date | string } = {},
): AssistantAnswer {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const question = questionRaw.trim();
  const lower = question.toLowerCase();
  const help: AssistantAnswer = { intent: 'help', answer: HELP_TEXT, results: [] };

  if (question === '' || /\bhelp\b|what can you do/.test(lower)) {
    return help;
  }

  const all = listAllOpportunities(db).map(withScore);
  const open = all.filter((o) => o.status === 'open');

  if (/expir/.test(lower)) {
    const expiring = open
      .map((o) => ({ opportunity: o, days: daysUntil(o.expiration, now) }))
      .filter((x) => x.days !== null && x.days >= 0 && x.days <= 7)
      .sort(
        (a, b) => (a.days as number) - (b.days as number) || byScore(a.opportunity, b.opportunity),
      )
      .map((x) => x.opportunity);
    return {
      intent: 'expiring',
      answer:
        expiring.length === 0
          ? 'Nothing open expires within 7 days.'
          : `${expiring.length} open item(s) expire within 7 days: ${expiring
              .slice(0, 5)
              .map((o) => o.title)
              .join('; ')}.`,
      results: toRefs(expiring),
    };
  }

  if (/dividend/.test(lower)) {
    const today = now.toISOString().slice(0, 10);
    const upcoming = listDividendEvents(db, { upcomingFrom: today }).slice(0, 5);
    return {
      intent: 'dividends',
      answer:
        upcoming.length === 0
          ? 'No upcoming dividends tracked. Add schedules in the Paper portfolio panel.'
          : `Upcoming dividends: ${upcoming
              .map(
                (d) =>
                  `${d.symbol} ex ${d.exDate} $${d.amountPerShare.toFixed(2)}/share (pay ${d.payDate})`,
              )
              .join('; ')}.`,
      results: [],
    };
  }

  if (/income|earned|\bmade\b/.test(lower)) {
    const summary = getIncomeSummary(db, now);
    return {
      intent: 'income',
      answer: `Income this month $${summary.totalThisMonth.toFixed(2)} · all time $${summary.totalAllTime.toFixed(2)} across ${summary.entryCount} entr${summary.entryCount === 1 ? 'y' : 'ies'}.`,
      results: [],
    };
  }

  if (/complet|finished/.test(lower)) {
    const completed = all
      .filter((o) => o.status === 'completed')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      intent: 'completed',
      answer:
        completed.length === 0
          ? 'Nothing completed yet. Mark an opportunity Completed to start the list.'
          : `${completed.length} completed. Recent: ${completed
              .slice(0, 5)
              .map((o) => o.title)
              .join('; ')}.`,
      results: toRefs(completed),
    };
  }

  // Watch-symbol intent (symbol or documented synonym, word-boundary).
  const watches = listMarketWatches(db);
  const matchedWatch = watches.find((watch) =>
    watchKeywords(watch).some((keyword) =>
      new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(question),
    ),
  );
  if (matchedWatch) {
    const keywords = watchKeywords(matchedWatch);
    const matched = open
      .filter((o) =>
        keywords.some((keyword) =>
          new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(
            `${o.title} ${o.description} ${o.tags.join(' ')}`,
          ),
        ),
      )
      .sort(byScore);
    const latest = listMarketWatchesWithLatest(db).find((w) => w.id === matchedWatch.id);
    const priceText =
      latest?.latestValue === null || latest?.latestValue === undefined
        ? 'no snapshot yet'
        : `latest ${latest.latestUnit === 'percent' ? `${latest.latestValue.toFixed(2)}%` : `$${latest.latestValue.toFixed(2)}`} (${(latest.latestObservedAt ?? '').slice(0, 10)})`;
    return {
      intent: 'watch',
      answer: `${matchedWatch.symbol} (${matchedWatch.kind}): ${priceText}. ${matched.length} related open item(s).`,
      results: toRefs(matched),
    };
  }

  // Best-in-category intent.
  const categories = [...new Set(all.map((o) => o.category))].sort((a, b) => b.length - a.length);
  const category = categories.find((c) => lower.includes(c.toLowerCase()));
  if (category && /\b(best|top)\b/.test(lower)) {
    const ranked = open
      .filter((o) => o.category.toLowerCase() === category.toLowerCase())
      .sort(byScore);
    return {
      intent: 'best-category',
      answer:
        ranked.length === 0
          ? `No open ${category} opportunities right now.`
          : `Best open ${category}: ${ranked
              .slice(0, 3)
              .map((o) => `${o.title} (score ${(o.score ?? 0).toFixed(2)})`)
              .join('; ')}.`,
      results: toRefs(ranked),
    };
  }

  // Keyword fallback over titles/descriptions/tags.
  const stopwords = new Set(['what', 'show', 'find', 'best', 'any', 'the', 'and', 'for']);
  const tokens = (lower.match(/[a-z0-9]+/g) ?? []).filter(
    (t) => t.length >= 3 && !stopwords.has(t),
  );
  if (tokens.length > 0) {
    const matches = open
      .filter((o) => {
        const haystack = `${o.title} ${o.description} ${o.tags.join(' ')}`.toLowerCase();
        return tokens.some((token) => haystack.includes(token));
      })
      .sort(byScore);
    return {
      intent: 'search',
      answer:
        matches.length === 0
          ? `No open matches for "${question}". Try "help" for ideas.`
          : `${matches.length} open match(es) for "${question}": ${matches
              .slice(0, 5)
              .map((o) => o.title)
              .join('; ')}.`,
      results: toRefs(matches),
    };
  }

  return help;
}

export function buildTodayBriefing(
  db: Database.Database,
  options: { now?: Date | string } = {},
): TodayBriefing {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const analytics = getAnalytics(db, { now });
  const recommendations = getRecommendations(db, { now, limit: 1 });
  return {
    newLast7Days: analytics.addedLast7Days,
    expiringSoon7Days: analytics.expiringSoon.length,
    topRecommendationTitle: recommendations[0]?.opportunity.title ?? null,
    incomeThisMonth: getIncomeSummary(db, now).totalThisMonth,
  };
}

function round2(value: number | null): number | null {
  return value === null ? null : Math.round(value * 100) / 100;
}

/**
 * LLM-backed assistant (Sprint 31): when enabled in settings, sends a
 * compact digest of the user's own top/expiring opportunities to their
 * local Ollama process only. Any failure falls back to the deterministic
 * assistant with a visible warning — the LLM is never a hard dependency.
 */
export async function askAssistantWithLlm(
  db: Database.Database,
  question: string,
  options: OllamaClientOptions & { now?: Date | string } = {},
): Promise<AssistantAnswer> {
  const settings = getSettings(db);
  const fallback = (warning: string): AssistantAnswer => ({
    ...askAssistant(db, question, { now: options.now }),
    mode: 'fallback',
    warning,
  });

  if (!settings.llmEnabled) {
    return fallback('Local LLM is off — showing the deterministic answer.');
  }

  try {
    const top = searchOpportunities(db, { status: 'open' }).slice(0, 8);
    const expiring = searchOpportunities(db, {
      status: 'open',
      expiringWithinDays: 7,
    }).slice(0, 5);
    const byId = new Map<string, Opportunity>();
    for (const item of [...top, ...expiring]) {
      byId.set(item.id, item);
    }
    const contextItems = [...byId.values()];
    const context = {
      opportunities: contextItems.map((o) => ({
        id: o.id,
        title: o.title,
        category: o.category,
        reward: o.reward,
        rewardType: o.rewardType,
        minutes: o.estimatedMinutes,
        difficulty: o.difficulty,
        risk: o.risk,
        probability: o.probability,
        score: round2(o.score),
        hourlyEstimate: round2(expectedHourlyValue(o)),
        expiresAt: o.expiration,
        source: o.source,
      })),
      watches: listMarketWatchesWithLatest(db)
        .slice(0, 10)
        .map((w) => ({
          symbol: w.symbol,
          kind: w.kind,
          latestValue: w.latestValue,
          unit: w.latestUnit,
          observedAt: w.latestObservedAt,
        })),
      incomeThisMonth: getIncomeSummary(db, options.now).totalThisMonth,
    };

    const answerText = await chatWithOllama(
      { fetchFn: options.fetchFn, baseUrl: options.baseUrl, model: settings.llmModel },
      [
        {
          role: 'system',
          content:
            'You are the Money OS assistant running locally. Answer using ONLY the JSON context provided. ' +
            'Rank the best opportunities for the user and explain each pick in one sentence citing its score, hourly value, probability, or expiry from the context. ' +
            'Never invent prices, urls, or deadlines. Be concise.',
        },
        {
          role: 'user',
          content: `Question: ${question}\nContext:\n${JSON.stringify(context)}`,
        },
      ],
    );

    return {
      intent: 'llm',
      answer: answerText,
      results: contextItems.slice(0, 3).map((o) => ({ id: o.id, title: o.title })),
      mode: 'llm',
      model: settings.llmModel,
    };
  } catch (err) {
    return fallback(
      `Local LLM unavailable (${settings.llmModel}): ${err instanceof Error ? err.message : String(err)} — showing deterministic answer.`,
    );
  }
}
