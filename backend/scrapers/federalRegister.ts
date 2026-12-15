import type Database from 'better-sqlite3';
import type { ScraperRunSummary } from '../../shared/scraper';
import { loadOpportunities } from '../seed';
import type { RawOpportunityInput } from '../normalize';
import { PoliteHttpClient } from './http';
import type { RobotPolicy } from './robots';
import type { Scraper, ScraperContext } from './types';

export const FEDERAL_REGISTER_ORIGIN = 'https://www.federalregister.gov';
export const FEDERAL_REGISTER_SOURCE_ID = 'federal-register';
/** Internal Revenue Service agency id (Federal Register agencies API). */
export const IRS_AGENCY_ID = 254;

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function stripTags(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text: string, maxLength = 500): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

function agencyLabels(doc: UnknownRecord): { names: string[]; slugs: string[] } {
  const agencies = Array.isArray(doc.agencies) ? doc.agencies : [];
  const names: string[] = [];
  const slugs: string[] = [];
  for (const agency of agencies) {
    const record = asRecord(agency);
    if (!record) {
      continue;
    }
    const name = asString(record.name);
    const slug = asString(record.slug);
    if (name) names.push(name);
    if (slug) slugs.push(slug);
  }
  return { names, slugs };
}

/**
 * Maps a Federal Register documents payload (verified live 2026-12-14:
 * results carry title/type/abstract/html_url/publication_date/agencies;
 * deadline keys appear when relevant) into raw opportunity inputs.
 * Documents without a title are skipped; reward stays unspecified
 * (these are notices/rules, not cash offers — never invent a reward).
 */
export function parseFederalRegisterDocuments(payload: unknown): RawOpportunityInput[] {
  const root = asRecord(payload);
  if (!root || !Array.isArray(root.results)) {
    throw new Error('Unexpected Federal Register payload: missing results[]');
  }

  const items: RawOpportunityInput[] = [];
  for (const entry of root.results) {
    const doc = asRecord(entry);
    if (!doc) {
      continue;
    }
    const title = asString(doc.title);
    if (title === '') {
      continue;
    }
    const { names, slugs } = agencyLabels(doc);
    const agencyText = [...names, ...slugs].join(' ').toLowerCase();
    const isTax = agencyText.includes('internal revenue') || agencyText.includes('treasury');
    const commentsClose = asString(doc.comments_close_date);
    const effectiveOn = asString(doc.effective_on);
    const documentNumber = asString(doc.document_number);
    const type = asString(doc.type);

    const requirementParts = [
      documentNumber ? `Federal Register document ${documentNumber}` : '',
      type ? `Type: ${type}` : '',
      commentsClose ? `Comments close: ${commentsClose}` : '',
    ].filter((part) => part !== '');

    items.push({
      title,
      description: truncate(stripTags(asString(doc.abstract) || asString(doc.excerpts))),
      category: isTax ? 'Tax' : 'Government',
      reward: 0,
      rewardType: 'information',
      requirements: requirementParts.join('; '),
      expiration: commentsClose || effectiveOn || null,
      url: asString(doc.html_url) || asString(doc.url),
      tags: [...slugs, type.toLowerCase(), 'federal-register'].filter((t) => t !== ''),
    });
  }
  return items;
}

export interface FederalRegisterScraperOptions {
  http: PoliteHttpClient;
  getRobotPolicy: (origin: string) => Promise<RobotPolicy>;
  agencyIds?: number[];
  perPage?: number;
  /** Floor between requests to this host (ms); robots crawl-delay can raise it. */
  minIntervalFloorMs?: number;
  /** Registry source id (default: IRS feed). Distinct agency feeds get distinct ids. */
  sourceId?: string;
  name?: string;
}

export function createFederalRegisterScraper(options: FederalRegisterScraperOptions): Scraper {
  const agencyIds = options.agencyIds ?? [IRS_AGENCY_ID];
  const perPage = options.perPage ?? 20;
  const sourceId = options.sourceId ?? FEDERAL_REGISTER_SOURCE_ID;
  let validators: { etag: string | null; lastModified: string | null } = {
    etag: null,
    lastModified: null,
  };

  return {
    id: sourceId,
    name: options.name ?? 'Federal Register (IRS)',

    async run(db: Database.Database, context: ScraperContext = {}): Promise<ScraperRunSummary> {
      const nowFn = context.now ?? (() => new Date().toISOString());
      const summary: ScraperRunSummary = {
        sourceId,
        startedAt: nowFn(),
        finishedAt: '',
        fetched: 0,
        inserted: 0,
        duplicates: 0,
        failures: [],
        notModified: false,
        error: null,
      };

      try {
        const policy = await options.getRobotPolicy(FEDERAL_REGISTER_ORIGIN);
        const params = new URLSearchParams({ order: 'newest', per_page: String(perPage) });
        for (const agencyId of agencyIds) {
          params.append('conditions[agency_ids][]', String(agencyId));
        }
        const url = `${FEDERAL_REGISTER_ORIGIN}/api/v1/documents.json?${params.toString()}`;
        const path = new URL(url).pathname + new URL(url).search;
        if (!policy.isAllowed(path)) {
          summary.error = `Blocked by robots.txt: ${path}`;
          return finish(summary, nowFn);
        }

        const minIntervalMs = Math.max(
          options.minIntervalFloorMs ?? 1000,
          Math.floor((policy.crawlDelaySeconds ?? 0) * 1000),
        );
        const result = await options.http.getText(url, { ...validators, minIntervalMs });
        validators = { etag: result.etag, lastModified: result.lastModified };

        if (result.notModified) {
          summary.notModified = true;
          return finish(summary, nowFn);
        }

        const payload: unknown = JSON.parse(result.text);
        const rawItems = parseFederalRegisterDocuments(payload);
        summary.fetched = rawItems.length;
        const loaded = loadOpportunities(db, rawItems, {
          source: sourceId,
          now: nowFn,
        });
        summary.inserted = loaded.inserted;
        summary.duplicates = loaded.duplicates;
        summary.failures = loaded.failures;
      } catch (err) {
        summary.error = err instanceof Error ? err.message : String(err);
      }
      return finish(summary, nowFn);
    },
  };
}

function finish(summary: ScraperRunSummary, nowFn: () => string): ScraperRunSummary {
  summary.finishedAt = nowFn();
  return summary;
}
