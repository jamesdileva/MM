import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase } from '../database';
import { countOpportunities } from '../opportunities';
import { PoliteHttpClient, type FetchLike } from './http';
import { parseRobotsTxt, type RobotPolicy } from './robots';
import {
  createFederalRegisterScraper,
  parseFederalRegisterDocuments,
} from './federalRegister';

const NOW = '2026-12-14T12:00:00.000Z';
const nowFn = () => NOW;

/** Saved-shape fixture mirroring the live-verified API payload (2026-12-14). */
const FIXTURE_PAYLOAD = {
  description: 'Documents from Internal Revenue Service',
  count: 10000,
  results: [
    {
      title: 'Electronic Tax Administration Advisory Committee; Request for Nominations',
      type: 'Notice',
      abstract: 'The IRS is requesting <b>applications</b> &amp; nominations.',
      document_number: '2026-25336',
      html_url:
        'https://www.federalregister.gov/documents/2026/12/14/2026-25336/example-notice',
      publication_date: '2026-12-14',
      agencies: [
        { name: 'Internal Revenue Service', id: 254, slug: 'internal-revenue-service' },
      ],
    },
    {
      title: 'Example8462 regulation; comments invited',
      type: 'Rule',
      abstract: 'A proposed rule with a comment deadline.',
      document_number: '2026-99999',
      html_url: 'https://www.federalregister.gov/documents/2026/12/10/2026-99999/example-rule',
      publication_date: '2026-12-10',
      comments_close_date: '2027-01-15',
      agencies: [
        { name: 'Internal Revenue Service', id: 254, slug: 'internal-revenue-service' },
      ],
    },
    {
      title: 'EPA drinking water notice',
      type: 'Notice',
      abstract: 'An environmental notice.',
      document_number: '2026-11111',
      html_url: 'https://www.federalregister.gov/documents/2026/12/09/2026-11111/epa-notice',
      publication_date: '2026-12-09',
      agencies: [{ name: 'Environmental Protection Agency', id: 1, slug: 'epa' }],
    },
    { title: '', abstract: 'No title — must be skipped' },
  ],
};

const allowAllPolicy: RobotPolicy = parseRobotsTxt('User-agent: *\n');

function scraperWithFetch(fetchFn: FetchLike, policy: RobotPolicy = allowAllPolicy) {
  return createFederalRegisterScraper({
    http: new PoliteHttpClient({ fetchFn, minIntervalMs: 0 }),
    getRobotPolicy: async () => policy,
    perPage: 3,
    minIntervalFloorMs: 0,
  });
}

describe('parseFederalRegisterDocuments', () => {
  it('maps documents to raw opportunities (tax vs government, tags, deadlines)', () => {
    const items = parseFederalRegisterDocuments(FIXTURE_PAYLOAD);
    expect(items).toHaveLength(3);

    expect(items[0].category).toBe('Tax');
    expect(items[0].description).toBe('The IRS is requesting applications & nominations.');
    expect(items[0].rewardType).toBe('information');
    expect(items[0].tags).toContain('internal-revenue-service');

    expect(items[1].expiration).toBe('2027-01-15');
    expect(String(items[1].requirements)).toContain('Federal Register document 2026-99999');
    expect(String(items[1].requirements)).toContain('Comments close: 2027-01-15');

    expect(items[2].category).toBe('Government');
  });

  it('throws on a payload without results[]', () => {
    expect(() => parseFederalRegisterDocuments({})).toThrow(/missing results/);
    expect(() => parseFederalRegisterDocuments('nope')).toThrow(/missing results/);
  });
});

describe('Federal Register scraper (offline fixtures)', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-fr-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('inserts parsed documents once, then reports not-modified via conditional GET', async () => {
    const fetchFn: FetchLike = async (_url, init) => {
      if (init?.headers?.['If-None-Match'] === '"v1"') {
        return {
          status: 304,
          headers: { get: (n: string) => (n === 'etag' ? '"v1"' : null) },
          text: async () => '',
        };
      }
      return {
        status: 200,
        headers: { get: (n: string) => (n === 'etag' ? '"v1"' : null) },
        text: async () => JSON.stringify(FIXTURE_PAYLOAD),
      };
    };
    const scraper = scraperWithFetch(fetchFn);

    const first = await scraper.run(db, { now: nowFn });
    expect(first).toMatchObject({ fetched: 3, inserted: 3, duplicates: 0, error: null });
    expect(countOpportunities(db)).toBe(3);

    const second = await scraper.run(db, { now: nowFn });
    expect(second.notModified).toBe(true);
    expect(second.inserted).toBe(0);
    expect(countOpportunities(db)).toBe(3);
  });

  it('treats re-runs without validators as all-duplicates (idempotent)', async () => {
    const fetchFn: FetchLike = async () => ({
      status: 200,
      headers: { get: () => null },
      text: async () => JSON.stringify(FIXTURE_PAYLOAD),
    });
    // Fresh scraper each run = no cached validators.
    const first = await scraperWithFetch(fetchFn).run(db, { now: nowFn });
    const second = await scraperWithFetch(fetchFn).run(db, { now: nowFn });
    expect(first.inserted).toBe(3);
    expect(second).toMatchObject({ fetched: 3, inserted: 0, duplicates: 3 });
    expect(countOpportunities(db)).toBe(3);
  });

  it('aborts before fetching when robots disallows the API path', async () => {
    const fetchFn = vi.fn<FetchLike>(async () => {
      throw new Error('must not fetch');
    });
    const denyPolicy = parseRobotsTxt('User-agent: *\nDisallow: /api/\n');
    const summary = await scraperWithFetch(fetchFn, denyPolicy).run(db, { now: nowFn });
    expect(summary.error).toMatch(/robots\.txt/);
    expect(summary.inserted).toBe(0);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports HTTP failures in the summary instead of throwing', async () => {
    const fetchFn: FetchLike = async () => ({
      status: 429,
      headers: { get: (n: string) => (n === 'retry-after' ? '30' : null) },
      text: async () => 'slow down',
    });
    const summary = await scraperWithFetch(fetchFn).run(db, { now: nowFn });
    expect(summary.error).toMatch(/HTTP 429/);
    expect(summary.inserted).toBe(0);
    expect(countOpportunities(db)).toBe(0);
  });
});
