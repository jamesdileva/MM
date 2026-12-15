import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type Database from 'better-sqlite3';
import type { LoadSummary } from './seed';
import { loadOpportunities } from './seed';
import { listAllOpportunities } from './opportunities';
import { getSettings, setSettings } from './settings';
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings';
import type { NormalizeOptions, RawOpportunityInput } from './normalize';

export const EXPORT_FORMAT_VERSION = 1;

/**
 * Consistent single-file database snapshot via VACUUM INTO
 * (WAL-safe; overwrites the destination when present).
 */
export function exportDatabaseBackup(db: Database.Database, targetPath: string): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  if (existsSync(targetPath)) {
    rmSync(targetPath);
  }
  db.prepare('VACUUM INTO ?').run(targetPath);
}

/** Exports all opportunities as portable JSON (matching ids' data fields). */
export function exportOpportunitiesJson(
  db: Database.Database,
  targetPath: string,
  options: { now?: () => string } = {},
): { exported: number } {
  const opportunities = listAllOpportunities(db);
  const payload = {
    app: 'money-os',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: (options.now ?? (() => new Date().toISOString()))(),
    settings: getSettings(db),
    opportunities,
  };
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return { exported: opportunities.length };
}

/**
 * Imports an export JSON payload (array or {opportunities:[...]}).
 * Goes through the normalizer/loader: dedup applies, statuses are
 * preserved, timestamps refresh, and scores should be recomputed by
 * the caller (main calls rescoreAll after import).
 */
export function importOpportunitiesJson(
  db: Database.Database,
  sourcePath: string,
  options: NormalizeOptions = {},
): LoadSummary {
  const parsed: unknown = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const items = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { opportunities?: unknown }).opportunities)
      ? ((parsed as { opportunities: unknown[] }).opportunities)
      : null;
  if (!items) {
    throw new Error('Import file must contain an opportunities array');
  }

  // Settings travel with v1 exports when present (sanitized by the service).
  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
    const rawSettings = (parsed as { settings?: unknown }).settings;
    if (typeof rawSettings === 'object' && rawSettings !== null) {
      const candidate = rawSettings as Record<string, unknown>;
      const partial: Partial<AppSettings> = {};
      for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
        const value = candidate[key];
        if (typeof value === 'string' || typeof value === 'boolean') {
          (partial as Record<string, unknown>)[key] = value;
        }
      }
      setSettings(db, partial, options.now?.());
    }
  }

  return loadOpportunities(db, items as RawOpportunityInput[], options);
}
