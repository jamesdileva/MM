/** IPC channel names + bridge types shared by main, preload, and renderer. */

import type { Opportunity } from './opportunity';

export const DbPingChannel = 'db:ping';
export const OpportunitiesListChannel = 'opportunities:list';

export interface DbPingResult {
  initialized: boolean;
  schemaVersion: number;
}

export interface MoneyOSBridge {
  pingDb: () => Promise<DbPingResult>;
  listOpportunities: () => Promise<Opportunity[]>;
}

declare global {
  interface Window {
    moneyOS?: MoneyOSBridge;
  }
}
