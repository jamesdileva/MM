import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase } from './database';
import { getSettings, setSettings } from './settings';
import { normalizeOpportunity } from './normalize';
import { insertOpportunity, listAllOpportunities } from './opportunities';
import { exportDatabaseBackup, exportOpportunitiesJson, importOpportunitiesJson } from './backup';

const NOW = '2026-12-14T12:00:00.000Z';

describe('backup / export / import', () => {
  let dir: string;
  let db: Database.Database;
  let dbPath: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-backup-'));
    dbPath = join(dir, 'main.db');
    db = initializeDatabase(dbPath);
    insertOpportunity(
      db,
      normalizeOpportunity(
        {
          title: 'Exportable offer',
          description: 'Round-trip me',
          category: 'Cashback',
          reward: 42,
          estimatedMinutes: 15,
          difficulty: 2,
          risk: 1,
          country: 'US',
          url: 'https://example.com/exportable',
          source: 'seed',
          tags: ['card'],
          status: 'favorite',
        },
        { now: () => NOW },
      ),
    );
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('VACUUM backup restores as a readable database with the same rows', () => {
    const backupPath = join(dir, 'backup.db');
    exportDatabaseBackup(db, backupPath);
    expect(existsSync(backupPath)).toBe(true);

    const restored = initializeDatabase(backupPath);
    try {
      const items = listAllOpportunities(restored);
      expect(items).toHaveLength(1);
      expect(items[0].title).toBe('Exportable offer');
      expect(items[0].status).toBe('favorite');
    } finally {
      restored.close();
    }
  });

  it('JSON export -> import into a fresh DB preserves data fields and settings', () => {
    setSettings(db, { theme: 'light', country: 'CA', currency: 'EUR' });
    const exportPath = join(dir, 'export.json');
    const { exported } = exportOpportunitiesJson(db, exportPath, { now: () => NOW });
    expect(exported).toBe(1);
    expect(readFileSync(exportPath, 'utf8')).toContain('Exportable offer');

    const fresh = initializeDatabase(join(dir, 'fresh.db'));
    try {
      const summary = importOpportunitiesJson(fresh, exportPath, { now: () => NOW });
      expect(summary).toMatchObject({ inserted: 1, duplicates: 0, failures: [] });
      expect(getSettings(fresh)).toMatchObject({
        theme: 'light',
        country: 'CA',
        currency: 'EUR',
      });
      const items = listAllOpportunities(fresh);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        title: 'Exportable offer',
        reward: 42,
        category: 'Cashback',
        status: 'favorite',
        source: 'seed',
        url: 'https://example.com/exportable',
      });
      expect(items[0].tags).toEqual(['card']);

      const again = importOpportunitiesJson(fresh, exportPath, { now: () => NOW });
      expect(again).toMatchObject({ inserted: 0, duplicates: 1 });
    } finally {
      fresh.close();
    }
  });

  it('rejects import files without an opportunities array', () => {
    const badPath = join(dir, 'bad.json');
    writeFileSync(badPath, '{"nope":true}', 'utf8');
    expect(() => importOpportunitiesJson(db, badPath)).toThrow(/opportunities array/);
  });
});
