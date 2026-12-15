import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/settings';
import { initializeDatabase } from './database';
import { getSettings, setSettings } from './settings';

const NOW = '2026-12-14T12:00:00.000Z';

describe('settings service', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-settings-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns defaults before anything is stored', () => {
    expect(getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it('persists sanitized values and returns the full settings', () => {
    const updated = setSettings(
      db,
      { theme: 'light', country: 'ca', currency: 'eur', scraperFrequency: 'daily' },
      NOW,
    );
    expect(updated).toEqual({
      theme: 'light',
      country: 'CA',
      currency: 'EUR',
      scraperFrequency: 'daily',
      notificationsEnabled: true,
      llmEnabled: false,
      llmModel: 'llama3.1:8b',
    });
    expect(getSettings(db)).toEqual(updated);
  });

  it('falls back to defaults for invalid stored values', () => {
    const upsert = db.prepare(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    );
    upsert.run('theme', 'solarized', NOW);
    upsert.run('currency', 'ZZZ', NOW);
    upsert.run('country', 'USA!', NOW);
    const settings = getSettings(db);
    expect(settings.theme).toBe('dark');
    expect(settings.currency).toBe('USD');
    expect(settings.country).toBe('');
  });

  it('persists LLM settings and sanitizes invalid stored models', () => {
    const updated = setSettings(db, { llmEnabled: true, llmModel: 'qwen2.5:7b' }, NOW);
    expect(updated.llmEnabled).toBe(true);
    expect(updated.llmModel).toBe('qwen2.5:7b');

    const upsert = db.prepare(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    );
    upsert.run('llmModel', 'bad model!; rm', NOW);
    upsert.run('llmEnabled', 'junk', NOW);
    const sanitized = getSettings(db);
    expect(sanitized.llmModel).toBe('llama3.1:8b');
    expect(sanitized.llmEnabled).toBe(false);
  });

  it('only changes provided keys', () => {
    setSettings(db, { theme: 'light' }, NOW);
    const updated = setSettings(db, { country: 'GB' }, NOW);
    expect(updated.theme).toBe('light');
    expect(updated.country).toBe('GB');
    expect(updated.currency).toBe('USD');
  });
});
