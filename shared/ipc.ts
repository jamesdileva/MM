/** IPC channel names + bridge types shared by main, preload, and renderer. */

export const DbPingChannel = 'db:ping';

export interface DbPingResult {
  initialized: boolean;
  schemaVersion: number;
}

export interface MoneyOSBridge {
  pingDb: () => Promise<DbPingResult>;
}

declare global {
  interface Window {
    moneyOS?: MoneyOSBridge;
  }
}
