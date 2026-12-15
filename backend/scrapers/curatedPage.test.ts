import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase } from '../database';
import { countOpportunities } from '../opportunities';
import { createCuratedPageScraper, parseCuratedPage } from './curatedPage';
import { parseRobotsTxt, type RobotPolicy } from './robots';
import { PoliteHttpClient, type FetchLike } from './http';

const NOW = '2026-12-14T12:00:00.000Z';

const FIXTURE_HTML = `
<!doctype html><html><head><title>Fallback Title | Agency</title>
<meta name="description" content="A concise official summary of this benefit program and who it helps.">
</head><body><main>
<h1>How to apply for the example benefit and check your balance</h1>
<p>Intro paragraph with enough substantial text to be selected as descriptive content when meta is absent.</p>
<h2>Learn if you are eligible</h2>
<ul><li>Live in the state you apply in</li><li>Meet income limits</li></ul>
<p>Apply by January 15, 2027 through your local office.</p>
</main></body></html>`;

const allowAll: RobotPolicy = parseRobotsTxt('User-agent: *\n');

function fakeFetchOf(body: string): FetchLike {
  return async (_url, init) => {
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
      text: async () => body,
    };
  };
}

describe('parseCuratedPage', () => {
  it('prefers config title, meta description, eligibility section, and deadline', () => {
    const parsed = parseCuratedPage(FIXTURE_HTML, {
      title: 'Example benefit',
      url: 'https://www.usa.gov/example-benefit',
      category: 'Government',
      country: 'US',
      tags: ['benefits'],
    });
    expect(parsed.title).toBe('Example benefit');
    expect(parsed.description).toBe(
      'A concise official summary of this benefit program and who it helps.',
    );
    expect(parsed.requirements).toContain('Live in the state');
    expect(parsed.requirements).toContain('Meet income limits');
    expect(parsed.expiration).toBe('2027-01-15');
    expect(parsed.rewardType).toBe('information');
  });

  it('falls back to h1 and paragraph text without meta description', () => {
    const html = FIXTURE_HTML.replace(/<meta[^>]*>/, '');
    const parsed = parseCuratedPage(html, { url: 'https://www.irs.gov/example' });
    expect(parsed.title).toContain('How to apply for the example benefit');
    expect(parsed.description).toContain('Intro paragraph');
  });
});

describe('createCuratedPageScraper (offline fixtures)', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'money-os-curated-'));
    db = initializeDatabase(join(dir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  function makeScraper(fetchFn: FetchLike, policy: RobotPolicy = allowAll) {
    return createCuratedPageScraper({
      id: 'usa-gov',
      name: 'USA.gov benefits',
      pages: [
        {
          title: 'Example benefit',
          url: 'https://www.usa.gov/example-benefit',
          category: 'Government',
        },
      ],
      http: new PoliteHttpClient({ fetchFn, minIntervalMs: 0 }),
      getRobotPolicy: async () => policy,
      minIntervalFloorMs: 0,
    });
  }

  it('inserts once, then conditional GET reports not-modified', async () => {
    const scraper = makeScraper(fakeFetchOf(FIXTURE_HTML));
    const first = await scraper.run(db, { now: () => NOW });
    expect(first).toMatchObject({ fetched: 1, inserted: 1, duplicates: 0, error: null });
    expect(countOpportunities(db)).toBe(1);

    const second = await scraper.run(db, { now: () => NOW });
    expect(second.notModified).toBe(true);
    expect(second.inserted).toBe(0);
    expect(countOpportunities(db)).toBe(1);
  });

  it('aborts before fetching when robots disallows the page', async () => {
    const fetchFn = vi.fn<FetchLike>(async () => {
      throw new Error('must not fetch');
    });
    const deny = parseRobotsTxt('User-agent: *\nDisallow: /example-benefit\n');
    const summary = await makeScraper(fetchFn, deny).run(db, { now: () => NOW });
    expect(summary.error).toMatch(/robots\.txt/);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(countOpportunities(db)).toBe(0);
  });
});
