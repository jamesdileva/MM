import type Database from 'better-sqlite3';
import { isSourceEnabled } from '../settings';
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
