/** User settings shared by backend service, IPC, and renderer. */

export type ThemePreference = 'dark' | 'light';
export type ScraperFrequency = 'manual' | 'hourly' | 'daily';

export interface AppSettings {
  theme: ThemePreference;
  /** ISO-style 2-letter country code, or '' when unset (preference only in Phase 1). */
  country: string;
  /** ISO 4217 currency code used for reward formatting. */
  currency: string;
  /** Background refresh cadence while the app is open; 'manual' (default) never auto-runs. */
  scraperFrequency: ScraperFrequency;
  /** Local OS notifications after refresh runs (new scored items, ≤7d expiries). Off claims nothing. */
  notificationsEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  country: '',
  currency: 'USD',
  scraperFrequency: 'manual',
  notificationsEnabled: true,
};

export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const;
