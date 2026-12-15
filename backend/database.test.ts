import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getSchemaVersion, initializeDatabase, SCHEMA_VERSION } from './database';

describe('initializeDatabase', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-db-'));
    dbPath = join(dir, 'test.db');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates the database file and records the schema version', () => {
    const db = initializeDatabase(dbPath);
    try {
      expect(existsSync(dbPath)).toBe(true);
      expect(getSchemaVersion(db)).toBe(SCHEMA_VERSION);
    } finally {
      db.close();
    }
  });

  it('applies the opportunities migration exactly once', () => {
    const db = initializeDatabase(dbPath);
    try {
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'opportunities'")
        .get() as { name: string } | undefined;
      expect(table?.name).toBe('opportunities');
      const applied = db.prepare('SELECT COUNT(*) AS n FROM _migrations').get() as { n: number };
      expect(applied.n).toBe(SCHEMA_VERSION);
    } finally {
      db.close();
    }

    const reopened = initializeDatabase(dbPath);
    try {
      const applied = reopened
        .prepare('SELECT COUNT(*) AS n FROM _migrations')
        .get() as { n: number };
      expect(applied.n).toBe(SCHEMA_VERSION);
    } finally {
      reopened.close();
    }
  });

  it('is idempotent when re-opening an existing database', () => {
    const first = initializeDatabase(dbPath);
    first.close();

    const second = initializeDatabase(dbPath);
    try {
      expect(getSchemaVersion(second)).toBe(SCHEMA_VERSION);
    } finally {
      second.close();
    }
  });
});
