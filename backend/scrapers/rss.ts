import { load } from 'cheerio';
import type { RawOpportunityInput } from '../normalize';
import {
  createCuratedPageScraper,
  type CuratedPageScraperOptions,
} from './curatedPage';

export interface RssFeedConfig {
  category?: string;
  country?: string;
  tags?: string[];
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function stripTags(text: string): string {
  return clean(text.replace(/<[^>]*>/g, ' '));
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

/**
 * Parses RSS 2.0 (`item`) and Atom (`entry`) feeds into raw opportunities.
 * Feed publication dates are not expirations, so expiration stays null.
 */
export function parseRssFeed(xml: string, config: RssFeedConfig = {}): RawOpportunityInput[] {
  const $ = load(xml, { xml: true });
  const items: RawOpportunityInput[] = [];

  $('item').each((_, el) => {
    const title = clean($(el).find('title').first().text());
    const link =
      clean($(el).find('link').first().text()) ||
      clean($(el).find('guid').first().text());
    if (!title || !link) {
      return;
    }
    items.push({
      title,
      description: truncate(
        stripTags($(el).find('description').first().text()),
        500,
      ),
      category: config.category,
      reward: 0,
      rewardType: 'information',
      url: link,
      country: config.country,
      tags: config.tags ?? [],
    });
  });

  if (items.length === 0) {
    $('entry').each((_, el) => {
      const title = clean($(el).find('title').first().text());
      const link = $(el).find('link').first().attr('href') ?? '';
      if (!title || !link) {
        return;
      }
      items.push({
        title,
        description: truncate(
          stripTags(
            $(el).find('summary').first().text() ||
              $(el).find('content').first().text(),
          ),
          500,
        ),
        category: config.category,
        reward: 0,
        rewardType: 'information',
        url: link,
        country: config.country,
        tags: config.tags ?? [],
      });
    });
  }

  return items;
}

export interface RssScraperOptions
  extends Omit<CuratedPageScraperOptions, 'pages' | 'parsePage'> {
  feedUrl: string;
  category?: string;
  country?: string;
  tags?: string[];
}

export function createRssScraper(options: RssScraperOptions) {
  const { feedUrl, category, country, tags, ...rest } = options;
  return createCuratedPageScraper({
    ...rest,
    pages: [{ title: options.name, url: feedUrl, category, country, tags }],
    parsePage: (html) => parseRssFeed(html, { category, country, tags }),
  });
}
