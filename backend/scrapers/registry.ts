import type Database from 'better-sqlite3';
import { isSourceEnabled } from '../settings';
import { createCuratedPageScraper } from './curatedPage';
import { createEnergyGovScraper } from './energyGov';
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
  createScraper: (deps: ScraperDeps) => Scraper;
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
];

/** Instantiates every defined scraper once (preserves in-scraper caches like HTTP validators). */
export function createScrapers(
  deps: ScraperDeps,
  definitions: ScraperDefinition[] = SCRAPER_DEFINITIONS,
): Scraper[] {
  return definitions.map((definition) => definition.createScraper(deps));
}

/** Filters instantiated scrapers by their persisted enabled setting (default enabled). */
export function filterEnabledScrapers(db: Database.Database, scrapers: Scraper[]): Scraper[] {
  return scrapers.filter((scraper) => isSourceEnabled(db, scraper.id));
}
