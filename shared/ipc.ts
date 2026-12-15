/** IPC channel names + bridge types shared by main, preload, and renderer. */

import type { Opportunity } from './opportunity';
import type { ScraperRunSummary } from './scraper';

export const DbPingChannel = 'db:ping';
export const OpportunitiesListChannel = 'opportunities:list';
export const ScrapersRunChannel = 'scrapers:run';

export interface DbPingResult {
  initialized: boolean;
  schemaVersion: number;
}

export interface MoneyOSBridge {
  pingDb: () => Promise<DbPingResult>;
  listOpportunities: () => Promise<Opportunity[]>;
  runScrapers: () => Promise<ScraperRunSummary[]>;
}

declare global {
  interface Window {
    moneyOS?: MoneyOSBridge;
  }
}
