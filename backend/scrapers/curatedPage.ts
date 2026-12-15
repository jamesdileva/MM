import { load, type CheerioAPI } from 'cheerio';
import type Database from 'better-sqlite3';
import type { ScraperRunSummary } from '../../shared/scraper';
import { loadOpportunities } from '../seed';
import type { RawOpportunityInput } from '../normalize';
import { PoliteHttpClient } from './http';
import type { RobotPolicy } from './robots';
import type { Scraper, ScraperContext } from './types';

export interface CuratedPageConfig {
  /** Preferred display title; falls back to the page h1/title. */
  title?: string;
  url: string;
  category?: string;
  country?: string;
  tags?: string[];
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

function contentRoot($: CheerioAPI) {
  const main = $('main').first();
  if (main.length > 0) {
    return main;
  }
  const article = $('article').first();
  if (article.length > 0) {
    return article;
  }
  return $('body');
}

const SECTION_KEYWORDS = /eligib|qualif|requirement|how to apply|how you (?:apply|qualify)|claim/i;

function sectionRequirements($: CheerioAPI, root: ReturnType<typeof contentRoot>): string {
  let result = '';
  root.find('h2, h3').each((_, heading) => {
    if (result !== '') {
      return false;
    }
    if (!SECTION_KEYWORDS.test(clean($(heading).text()))) {
      return;
    }
    const parts: string[] = [];
    let cursor = $(heading).next();
    while (cursor.length > 0 && !cursor.is('h2, h3')) {
      if (cursor.is('ul, ol')) {
        cursor.find('li').each((__, li) => {
          const text = clean($(li).text());
          if (text) parts.push(text);
        });
      } else if (cursor.is('p')) {
        const text = clean(cursor.text());
        if (text) parts.push(text);
      }
      cursor = cursor.next();
    }
    if (parts.length > 0) {
      result = truncate(parts.join('; '), 700);
    }
  });
  return result;
}

const MONTHS: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
};

function parseDeadline(text: string): string | null {
  const keyword = /(?:deadline|apply by|expires?|last day|through|until)/i.exec(text);
  const scope = keyword ? text.slice(keyword.index, keyword.index + 120) : text;
  const iso = /(\d{4}-\d{2}-\d{2})/.exec(scope);
  if (iso) {
    return iso[1];
  }
  const long = new RegExp(
    `\\b(${Object.keys(MONTHS).join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`,
    'i',
  ).exec(scope);
  if (!long) {
    return null;
  }
  const month = MONTHS[long[1].toLowerCase()];
  const day = Number(long[2]);
  const year = Number(long[3]);
  if (month === undefined || day < 1 || day > 31) {
    return null;
  }
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Parses one curated public page into a raw opportunity:
 * config title → h1 → <title>; meta description or first substantial
 * paragraphs (own-words truncation); eligibility/apply section as
 * requirements; opportunistic deadline near deadline keywords.
 */
export function parseCuratedPage(html: string, config: CuratedPageConfig): RawOpportunityInput {
  const $ = load(html);
  const root = contentRoot($);

  const title =
    clean(config.title ?? '') ||
    clean(root.find('h1').first().text()) ||
    clean($('title').first().text());
  if (title === '') {
    throw new Error(`No title found for ${config.url}`);
  }

  const metaDescription = clean($('meta[name="description"]').attr('content') ?? '');
  const paragraphs: string[] = [];
  root.find('p').each((_, p) => {
    const text = clean($(p).text());
    if (text.length > 40) {
      paragraphs.push(text);
    }
  });
  const description = truncate(
    metaDescription.length >= 40 ? metaDescription : paragraphs.slice(0, 3).join(' '),
    500,
  );

  return {
    title,
    description,
    category: config.category,
    reward: 0,
    rewardType: 'information',
    requirements: sectionRequirements($, root),
    expiration: parseDeadline(clean(root.text())),
    url: config.url,
    country: config.country,
    tags: config.tags ?? [],
  };
}

export interface CuratedPageScraperOptions {
  id: string;
  name: string;
  pages: CuratedPageConfig[];
  http: PoliteHttpClient;
  getRobotPolicy: (origin: string) => Promise<RobotPolicy>;
  minIntervalFloorMs?: number;
  /** Per-source parser override (default: one opportunity per page). */
  parsePage?: (html: string, page: CuratedPageConfig) => RawOpportunityInput[];
}

/**
 * Sequential curated-page scraper: robots checked per origin before any
 * fetch, conditional GET per URL, per-page failures collected (never
 * abort the whole run), results loaded through the standard pipeline.
 */
export function createCuratedPageScraper(options: CuratedPageScraperOptions): Scraper {
  const validators = new Map<string, { etag: string | null; lastModified: string | null }>();
  const policies = new Map<string, RobotPolicy>();

  return {
    id: options.id,
    name: options.name,

    async run(db: Database.Database, context: ScraperContext = {}): Promise<ScraperRunSummary> {
      const nowFn = context.now ?? (() => new Date().toISOString());
      const summary: ScraperRunSummary = {
        sourceId: options.id,
        startedAt: nowFn(),
        finishedAt: '',
        fetched: 0,
        inserted: 0,
        duplicates: 0,
        failures: [],
        notModified: false,
        error: null,
      };

      for (const page of options.pages) {
        const pageTitle = page.title ?? page.url;
        try {
          const parsedUrl = new URL(page.url);
          let policy = policies.get(parsedUrl.origin);
          if (!policy) {
            policy = await options.getRobotPolicy(parsedUrl.origin);
            policies.set(parsedUrl.origin, policy);
          }
          const path = parsedUrl.pathname + parsedUrl.search;
          if (!policy.isAllowed(path)) {
            summary.failures.push({ title: pageTitle, error: `Blocked by robots.txt: ${path}` });
            continue;
          }

          const minIntervalMs = Math.max(
            options.minIntervalFloorMs ?? 1000,
            Math.floor((policy.crawlDelaySeconds ?? 0) * 1000),
          );
          const result = await options.http.getText(page.url, {
            ...validators.get(page.url),
            minIntervalMs,
          });
          validators.set(page.url, { etag: result.etag, lastModified: result.lastModified });
          if (result.notModified) {
            continue;
          }
          const rawItems = (options.parsePage ?? ((html, p) => [parseCuratedPage(html, p)]))(
            result.text,
            page,
          );
          summary.fetched += rawItems.length;

          const loaded = loadOpportunities(db, rawItems, { source: options.id, now: nowFn });
          summary.inserted += loaded.inserted;
          summary.duplicates += loaded.duplicates;
          summary.failures.push(...loaded.failures);
        } catch (err) {
          summary.failures.push({
            title: pageTitle,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      summary.notModified = summary.fetched === 0 && summary.failures.length === 0;
      if (summary.failures.length > 0) {
        summary.error =
          `${summary.failures.length} page(s) failed; first: ${summary.failures[0].error}`;
      }
      summary.finishedAt = nowFn();
      return summary;
    },
  };
}
