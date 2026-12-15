import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { migrations } from './migrations';

/** Latest applied migration version (kept in `meta` for the bridge/UI). */
export const SCHEMA_VERSION = migrations[migrations.length - 1].version;

/**
 * Opens (creating if needed) the local SQLite database at `dbPath`,
 * ensures bookkeeping tables exist, and applies any pending migrations
 * in order. Safe to call repeatedly and on Sprint 0 databases
 * (which have meta but no `_migrations` rows yet).
 */
export function initializeDatabase(dbPath: string): Database.Database {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS _migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = new Set(
    (db.prepare('SELECT version FROM _migrations').all() as { version: number }[]).map(
      (row) => row.version,
    ),
  );

  const applyPending = db.transaction(() => {
    const insertMigration = db.prepare(
      'INSERT INTO _migrations (version, name) VALUES (?, ?)',
    );
    const upsertMeta = db.prepare(
      'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    );
    for (const migration of migrations) {
      if (!applied.has(migration.version)) {
        db.exec(migration.sql);
        insertMigration.run(migration.version, migration.name);
      }
      upsertMeta.run('schema_version', String(migration.version));
    }
  });
  applyPending();

  return db;
}

export function getSchemaVersion(db: Database.Database): number {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get('schema_version') as
    | { value: string }
    | undefined;
  return row ? Number(row.value) : 0;
}
