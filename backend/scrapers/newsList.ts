import { load } from 'cheerio';
import type { RawOpportunityInput } from '../normalize';
import {
  createCuratedPageScraper,
  type CuratedPageScraperOptions,
} from './curatedPage';

const IRS_NAV_SLUGS = new Set([
  'working-families-tax-cuts',
  'tax-relief-in-disaster-situations',
  'topics-in-the-news',
  'irs-statements-and-announcements',
  'tax-articles-to-share',
  'posters-to-share',
]);

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

/**
 * Parses an IRS-newsroom-style index: release-title anchors under
 * /newsroom/<slug> (navigation slugs excluded), newest first as listed.
 */
export function parseNewsroomList(
  html: string,
  pageUrl: string,
  options: { limit?: number; category?: string; tags?: string[] } = {},
): RawOpportunityInput[] {
  const $ = load(html);
  const base = new URL(pageUrl);
  const limit = options.limit ?? 10;
  const seen = new Set<string>();
  const items: RawOpportunityInput[] = [];

  $('a[href]').each((_, el) => {
    if (items.length >= limit) {
      return false;
    }
    const href = $(el).attr('href') ?? '';
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      return;
    }
    if (url.origin !== base.origin) {
      return;
    }
    const match = /^\/newsroom\/([^/]+)\/?$/.exec(url.pathname);
    if (!match) {
      return;
    }
    const slug = match[1];
    if (IRS_NAV_SLUGS.has(slug) || slug.length < 20) {
      return;
    }
    const title = clean($(el).text());
    if (title.length < 25 || seen.has(url.href)) {
      return;
    }
    seen.add(url.href);
    const parentText = clean($(el).closest('li, tr').text() || $(el).parent().text());
    items.push({
      title,
      description: truncate(parentText && parentText !== title ? parentText : title, 300),
      category: options.category ?? 'Tax',
      reward: 0,
      rewardType: 'information',
      url: url.href,
      tags: options.tags ?? ['irs', 'newsroom'],
    });
  });

  return items;
}

export interface NewsroomListScraperOptions
  extends Omit<CuratedPageScraperOptions, 'pages' | 'parsePage'> {
  pageUrl: string;
  limit?: number;
}

export function createNewsroomListScraper(options: NewsroomListScraperOptions) {
  const { pageUrl, limit, ...rest } = options;
  return createCuratedPageScraper({
    ...rest,
    pages: [{ title: options.name, url: pageUrl, category: 'Tax', tags: ['irs', 'newsroom'] }],
    parsePage: (html, page) => parseNewsroomList(html, page.url, { limit }),
  });
}
