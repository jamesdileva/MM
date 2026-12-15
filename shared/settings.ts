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
  /** Optional local Ollama assistant (1234-style localhost only); off by default, never auto-downloads models. */
  llmEnabled: boolean;
  /** Ollama model name, e.g. 'llama3.1:8b'. */
  llmModel: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  country: '',
  currency: 'USD',
  scraperFrequency: 'manual',
  notificationsEnabled: true,
  llmEnabled: false,
  llmModel: 'llama3.1:8b',
};

export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const;
