import type Database from 'better-sqlite3';
import type { ScraperSourceStatus } from '../../shared/scraper';
import { getLatestRunBySource } from '../scraperLogs';
import { isSourceEnabled } from '../settings';
import { createCuratedPageScraper } from './curatedPage';
import { createEnergyGovScraper } from './energyGov';
import { createNewsroomListScraper } from './newsList';
import { createRssScraper } from './rss';
import { createSteamSpecialsScraper } from './steam';
import { createWatchlistFilteredRssScraper } from './watchNews';
import {
  createFederalRegisterScraper,
  FEDERAL_REGISTER_ORIGIN,
  FEDERAL_REGISTER_SOURCE_ID,
} from './federalRegister';
import type { PoliteHttpClient } from './http';
import type { RobotPolicy } from './robots';
import type { Scraper } from './types';

export interface ScraperDeps {
  http: PoliteHttpClient;
  getRobotPolicy: (origin: string) => Promise<RobotPolicy>;
}

/** One allowlisted source. Adding a source = adding a definition here only. */
export interface ScraperDefinition {
  id: string;
  name: string;
  homepageUrl: string;
  createScraper: (deps: ScraperDeps, db?: Database.Database) => Scraper;
}

export const SCRAPER_DEFINITIONS: ScraperDefinition[] = [
  {
    id: FEDERAL_REGISTER_SOURCE_ID,
    name: 'Federal Register (IRS)',
    homepageUrl: FEDERAL_REGISTER_ORIGIN,
    createScraper: (deps) =>
      createFederalRegisterScraper({
        http: deps.http,
        getRobotPolicy: deps.getRobotPolicy,
        perPage: 20,
      }),
  },
  {
    id: 'usa-gov',
    name: 'USA.gov benefits',
    homepageUrl: 'https://www.usa.gov',
    createScraper: (deps) =>
      createCuratedPageScraper({
        ...deps,
        id: 'usa-gov',
        name: 'USA.gov benefits',
        pages: [
          {
            title: 'SNAP food assistance',
            url: 'https://www.usa.gov/food-stamps',
            category: 'Government',
            country: 'US',
            tags: ['benefits', 'food'],
          },
          {
            title: 'Housing help programs',
            url: 'https://www.usa.gov/housing-help',
            category: 'Government',
            country: 'US',
            tags: ['benefits', 'housing'],
          },
          {
            title: 'Help with utility bills',
            url: 'https://www.usa.gov/help-with-utility-bills',
            category: 'Government',
            country: 'US',
            tags: ['benefits', 'utilities'],
          },
        ],
      }),
  },
  {
    id: 'irs-credits',
    name: 'IRS credits',
    homepageUrl: 'https://www.irs.gov',
    createScraper: (deps) =>
      createCuratedPageScraper({
        ...deps,
        id: 'irs-credits',
        name: 'IRS credits',
        pages: [
          {
            title: 'Earned Income Tax Credit (EITC)',
            url: 'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit-eitc',
            category: 'Tax',
            country: 'US',
            tags: ['tax-credits', 'eitc'],
          },
          {
            title: 'Child Tax Credit',
            url: 'https://www.irs.gov/credits-deductions/individuals/child-tax-credit-and-credit-for-other-dependents',
            category: 'Tax',
            country: 'US',
            tags: ['tax-credits', 'children'],
          },
          {
            title: 'Clean vehicle & energy credits',
            url: 'https://www.irs.gov/credits-deductions/clean-vehicle-and-energy-credits',
            category: 'Tax',
            country: 'US',
            tags: ['tax-credits', 'energy'],
          },
        ],
      }),
  },
  {
    id: 'energy-gov',
    name: 'Energy.gov home upgrades',
    homepageUrl: 'https://www.energy.gov',
    createScraper: (deps) => createEnergyGovScraper(deps),
  },
  {
    id: 'energystar',
    name: 'ENERGY STAR rebate finder',
    homepageUrl: 'https://www.energystar.gov',
    createScraper: (deps) =>
      createCuratedPageScraper({
        ...deps,
        id: 'energystar',
        name: 'ENERGY STAR rebate finder',
        pages: [
          {
            title: 'ENERGY STAR Rebate Finder',
            url: 'https://www.energystar.gov/rebate-finder',
            category: 'Government',
            country: 'US',
            tags: ['energy', 'rebates'],
          },
        ],
      }),
  },
  {
    id: 'federal-register-treasury',
    name: 'Federal Register (Treasury)',
    homepageUrl: FEDERAL_REGISTER_ORIGIN,
    createScraper: (deps) =>
      createFederalRegisterScraper({
        http: deps.http,
        getRobotPolicy: deps.getRobotPolicy,
        agencyIds: [497],
        perPage: 20,
        sourceId: 'federal-register-treasury',
        name: 'Federal Register (Treasury)',
      }),
  },
  {
    id: 'cfpb-newsroom',
    name: 'CFPB newsroom',
    homepageUrl: 'https://www.consumerfinance.gov',
    createScraper: (deps) =>
      createRssScraper({
        ...deps,
        id: 'cfpb-newsroom',
        name: 'CFPB newsroom',
        feedUrl: 'https://www.consumerfinance.gov/about-us/newsroom/feed/',
        category: 'Government',
        tags: ['cfpb', 'consumer-finance'],
      }),
  },
  {
    id: 'irs-newsroom',
    name: 'IRS newsroom',
    homepageUrl: 'https://www.irs.gov',
    createScraper: (deps) =>
      createNewsroomListScraper({
        ...deps,
        id: 'irs-newsroom',
        name: 'IRS newsroom',
        pageUrl: 'https://www.irs.gov/newsroom',
        limit: 10,
      }),
  },
  {
    id: 'steam-specials',
    name: 'Steam specials',
    homepageUrl: 'https://store.steampowered.com',
    createScraper: (deps) =>
      createSteamSpecialsScraper({ ...deps, id: 'steam-specials', name: 'Steam specials' }),
  },
  {
    id: 'class-actions',
    name: 'Class actions (official sites)',
    homepageUrl: 'https://upgradewebsitesettlement.com',
    createScraper: (deps) =>
      createCuratedPageScraper({
        ...deps,
        id: 'class-actions',
        name: 'Class actions (official sites)',
        pages: [
          {
            title: 'Fisher v. Upgrade settlement — claim by Jan 22, 2027',
            url: 'https://upgradewebsitesettlement.com/',
            category: 'Class Action',
            country: 'US',
            tags: ['settlement', 'claim-deadline'],
          },
          {
            title: 'RealPage rental settlement — claim by Jan 29, 2027',
            url: 'https://www.realpagerentalsettlement.com/',
            category: 'Class Action',
            country: 'US',
            tags: ['settlement', 'claim-deadline'],
          },
        ],
      }),
  },
  {
    id: 'fed-news',
    name: 'Federal Reserve news',
    homepageUrl: 'https://www.federalreserve.gov',
    createScraper: (deps, db) =>
      createWatchlistFilteredRssScraper(() => db, {
        ...deps,
        id: 'fed-news',
        name: 'Federal Reserve news',
        feedUrls: ['https://www.federalreserve.gov/feeds/press_all.xml'],
        tags: ['federal-reserve', 'news'],
      }),
  },
  {
    id: 'bls-news',
    name: 'BLS news (employment + CPI)',
    homepageUrl: 'https://www.bls.gov',
    createScraper: (deps, db) =>
      createWatchlistFilteredRssScraper(() => db, {
        ...deps,
        id: 'bls-news',
        name: 'BLS news (employment + CPI)',
        feedUrls: [
          'https://www.bls.gov/feed/empsit.rss',
          'https://www.bls.gov/feed/cpi.rss',
        ],
        tags: ['bls', 'news'],
      }),
  },
  {
    id: 'coindesk-news',
    name: 'CoinDesk news',
    homepageUrl: 'https://www.coindesk.com',
    createScraper: (deps, db) =>
      createWatchlistFilteredRssScraper(() => db, {
        ...deps,
        id: 'coindesk-news',
        name: 'CoinDesk news',
        feedUrls: ['https://www.coindesk.com/arc/outboundfeeds/rss/'],
        tags: ['coindesk', 'news'],
      }),
  },
];

/** Instantiates every defined scraper once (preserves in-scraper caches like HTTP validators). */
export function createScrapers(
  deps: ScraperDeps,
  db?: Database.Database,
  definitions: ScraperDefinition[] = SCRAPER_DEFINITIONS,
): Scraper[] {
  return definitions.map((definition) => definition.createScraper(deps, db));
}

/** Filters instantiated scrapers by their persisted enabled setting (default enabled). */
export function filterEnabledScrapers(db: Database.Database, scrapers: Scraper[]): Scraper[] {
  return scrapers.filter((scraper) => isSourceEnabled(db, scraper.id));
}

/** Status rows for every defined source (enabled flag + latest logged run). */
export function listScraperStatuses(
  db: Database.Database,
  definitions: ScraperDefinition[] = SCRAPER_DEFINITIONS,
): ScraperSourceStatus[] {
  return definitions.map((definition) => {
    const latest = getLatestRunBySource(db, definition.id);
    return {
      id: definition.id,
      name: definition.name,
      homepageUrl: definition.homepageUrl,
      enabled: isSourceEnabled(db, definition.id),
      lastRunAt: latest?.startedAt ?? null,
      lastInserted: latest?.inserted ?? null,
      lastError: latest?.error ?? null,
    };
  });
}
