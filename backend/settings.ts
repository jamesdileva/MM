import type Database from 'better-sqlite3';
import {
  DEFAULT_SETTINGS,
  SUPPORTED_CURRENCIES,
  type AppSettings,
  type ScraperFrequency,
  type ThemePreference,
} from '../shared/settings';

type SettingsKey = keyof AppSettings;

const THEMES: ThemePreference[] = ['dark', 'light'];
const FREQUENCIES: ScraperFrequency[] = ['manual', 'hourly', 'daily'];

/** Canonical storage form (all values are text; booleans are 'true'/'false'). */
function sanitizeValue(key: SettingsKey, value: string): string {
  switch (key) {
    case 'theme':
      return THEMES.includes(value as ThemePreference) ? value : DEFAULT_SETTINGS.theme;
    case 'scraperFrequency':
      return FREQUENCIES.includes(value as ScraperFrequency)
        ? value
        : DEFAULT_SETTINGS.scraperFrequency;
    case 'currency': {
      const upper = value.toUpperCase();
      return (SUPPORTED_CURRENCIES as readonly string[]).includes(upper)
        ? upper
        : DEFAULT_SETTINGS.currency;
    }
    case 'country': {
      const upper = value.toUpperCase();
      return /^[A-Z]{2}$/.test(upper) || upper === '' ? upper : '';
    }
    case 'notificationsEnabled':
      // Anything but an explicit 'false' falls back to the enabled default.
      return value === 'false' ? 'false' : 'true';
    case 'llmEnabled':
      return value === 'true' ? 'true' : 'false';
    case 'llmModel': {
      const trimmed = value.trim();
      return /^[A-Za-z0-9._:-]{1,100}$/.test(trimmed) ? trimmed : DEFAULT_SETTINGS.llmModel;
    }
  }
}

/** Reads all settings, falling back to defaults for missing/invalid values. */
export function getSettings(db: Database.Database): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as {
    key: string;
    value: string;
  }[];
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const storage: Record<SettingsKey, string> = {
    theme: DEFAULT_SETTINGS.theme,
    country: DEFAULT_SETTINGS.country,
    currency: DEFAULT_SETTINGS.currency,
    scraperFrequency: DEFAULT_SETTINGS.scraperFrequency,
    notificationsEnabled: String(DEFAULT_SETTINGS.notificationsEnabled),
    llmEnabled: String(DEFAULT_SETTINGS.llmEnabled),
    llmModel: DEFAULT_SETTINGS.llmModel,
  };
  (Object.keys(DEFAULT_SETTINGS) as SettingsKey[]).forEach((key) => {
    const raw = stored.get(key);
    if (raw !== undefined) {
      storage[key] = sanitizeValue(key, raw);
    }
  });
  return {
    theme: storage.theme as ThemePreference,
    country: storage.country,
    currency: storage.currency,
    scraperFrequency: storage.scraperFrequency as ScraperFrequency,
    notificationsEnabled: storage.notificationsEnabled === 'true',
    llmEnabled: storage.llmEnabled === 'true',
    llmModel: storage.llmModel,
  };
}

export function getSettingValue(db: Database.Database, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    { value: string } | undefined;
  return row ? row.value : null;
}

export function setSettingValue(
  db: Database.Database,
  key: string,
  value: string,
  updatedAt: string = new Date().toISOString(),
): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
    key,
    value,
    updatedAt,
  );
}

export function sourceEnabledKey(sourceId: string): string {
  return `source:${sourceId}:enabled`;
}

/** Per-source enable toggle (default enabled; stored as 'true'/'false'). */
export function isSourceEnabled(db: Database.Database, sourceId: string): boolean {
  return getSettingValue(db, sourceEnabledKey(sourceId)) !== 'false';
}

export function setSourceEnabled(
  db: Database.Database,
  sourceId: string,
  enabled: boolean,
  updatedAt?: string,
): void {
  setSettingValue(db, sourceEnabledKey(sourceId), enabled ? 'true' : 'false', updatedAt);
}

/** Persists the provided settings (sanitized). Returns the full updated settings. */
export function setSettings(
  db: Database.Database,
  partial: Partial<AppSettings>,
  updatedAt: string = new Date().toISOString(),
): AppSettings {
  const upsert = db.prepare(
    'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
  );
  const apply = db.transaction(() => {
    (Object.keys(DEFAULT_SETTINGS) as SettingsKey[]).forEach((key) => {
      const value = partial[key];
      if ((key === 'notificationsEnabled' || key === 'llmEnabled') && typeof value === 'boolean') {
        upsert.run(key, String(value), updatedAt);
      } else if (typeof value === 'string') {
        upsert.run(key, sanitizeValue(key, value), updatedAt);
      }
    });
  });
  apply();
  return getSettings(db);
}
