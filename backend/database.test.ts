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
