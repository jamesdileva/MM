import { load, type CheerioAPI } from 'cheerio';
import type { RawOpportunityInput } from '../normalize';
import {
  createCuratedPageScraper,
  type CuratedPageConfig,
  type CuratedPageScraperOptions,
} from './curatedPage';

export const ENERGY_GOV_SOURCE_ID = 'energy-gov';
export const ENERGY_GOV_UPGRADES_URL = 'https://www.energy.gov/save/home-upgrades';

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

function firstAmount(text: string): number {
  const match = /\$([\d,]+(?:\.\d+)?)/.exec(text);
  if (!match) {
    return 0;
  }
  const value = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(value) ? value : 0;
}

interface Candidate {
  title: string;
  text: string;
}

/** Live-verified structure (2026-12-14): USWDS accordion buttons + controlled panels. */
function collectFromAccordions($: CheerioAPI): Candidate[] {
  const candidates: Candidate[] = [];
  $('.usa-accordion__button').each((_, el) => {
    const title = clean($(el).text());
    const controls = $(el).attr('aria-controls');
    if (!title || !controls) {
      return;
    }
    const text = clean($(`#${controls}`).text());
    if (text.includes('Amount:')) {
      candidates.push({ title, text });
    }
  });
  return candidates;
}

function collectFromListItems($: CheerioAPI): Candidate[] {
  const candidates: Candidate[] = [];
  $('li').each((_, el) => {
    const text = clean($(el).text());
    if (!text.includes('Amount:')) {
      return;
    }
    const heading = $(el).find('h2, h3, h4, strong, a').first();
    const title = clean(heading.text()) || text.split(/Amount:/)[0].trim();
    if (title) {
      candidates.push({ title, text });
    }
  });
  return candidates;
}

function collectFromHeadings($: CheerioAPI): Candidate[] {
  const candidates: Candidate[] = [];
  $('h2, h3, h4').each((_, el) => {
    const title = clean($(el).text());
    if (!title) {
      return;
    }
    const parts: string[] = [];
    let cursor = $(el).next();
    while (cursor.length > 0 && !cursor.is('h2, h3, h4')) {
      parts.push(clean(cursor.text()));
      cursor = cursor.next();
    }
    const text = parts.filter((part) => part !== '').join(' ');
    if (text.includes('Amount:')) {
      candidates.push({ title, text });
    }
  });
  return candidates;
}

/**
 * Parses Energy.gov's Home Upgrades page: one raw opportunity per
 * appliance/upgrade entry carrying an "Amount:" line. Reward is the
 * first stated dollar cap (primary program); full amount/access text
 * is preserved in requirements.
 */
export function parseEnergyUpgrades(html: string, pageUrl: string): RawOpportunityInput[] {
  const $ = load(html);
  let candidates = collectFromAccordions($);
  if (candidates.length < 3) {
    candidates = collectFromListItems($);
  }
  if (candidates.length < 3) {
    const fromHeadings = collectFromHeadings($);
    if (fromHeadings.length > candidates.length) {
      candidates = fromHeadings;
    }
  }

  const seen = new Set<string>();
  const items: RawOpportunityInput[] = [];
  for (const candidate of candidates) {
    const key = candidate.title.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const amountIndex = candidate.text.indexOf('Amount:');
    const amountText = amountIndex >= 0 ? candidate.text.slice(amountIndex) : candidate.text;
    items.push({
      title: candidate.title,
      description: truncate(candidate.text.replace(/Amount:[\s\S]*$/, '').trim(), 300),
      category: 'Government',
      reward: firstAmount(amountText),
      rewardType: 'cash',
      requirements: truncate(amountText, 700),
      expiration: null,
      url: `${pageUrl}?upgrade=${slugify(candidate.title)}`,
      country: 'US',
      tags: ['energy', 'rebates', slugify(candidate.title)],
    });
  }
  return items;
}

export function createEnergyGovScraper(
  options: Omit<CuratedPageScraperOptions, 'id' | 'name' | 'pages' | 'parsePage'>,
) {
  const page: CuratedPageConfig = {
    title: 'Home energy upgrades — tax credits & rebates',
    url: ENERGY_GOV_UPGRADES_URL,
    category: 'Government',
    country: 'US',
  };
  return createCuratedPageScraper({
    ...options,
    id: ENERGY_GOV_SOURCE_ID,
    name: 'Energy.gov home upgrades',
    pages: [page],
    parsePage: (html, config) => parseEnergyUpgrades(html, config.url),
  });
}
