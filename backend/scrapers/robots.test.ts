import { describe, expect, it, vi } from 'vitest';
import { createRobotPolicyFetcher, parseRobotsTxt } from './robots';

describe('parseRobotsTxt', () => {
  it('honors longest-match with Allow overriding a shorter Disallow', () => {
    const policy = parseRobotsTxt(`
      User-agent: *
      Disallow: /private/
      Allow: /private/public
    `);
    expect(policy.isAllowed('/private/public/page')).toBe(true);
    expect(policy.isAllowed('/private/secret')).toBe(false);
    expect(policy.isAllowed('/open/page')).toBe(true);
  });

  it('supports wildcards and $ anchors', () => {
    const policy = parseRobotsTxt(`
      User-agent: *
      Disallow: /*.pdf$
    `);
    expect(policy.isAllowed('/documents/a.pdf')).toBe(false);
    expect(policy.isAllowed('/documents/a.pdfx')).toBe(true);
    expect(policy.isAllowed('/documents/a.html')).toBe(true);
  });

  it('prefers the group matching our UA token over *', () => {
    const policy = parseRobotsTxt(
      `
      User-agent: *
      Disallow: /

      User-agent: MoneyOS
      Disallow: /
      Allow: /api/
      Disallow: /api/internal
      Crawl-delay: 7
      `,
      'MoneyOS',
    );
    expect(policy.isAllowed('/api/documents.json')).toBe(true);
    expect(policy.isAllowed('/api/internal/stats')).toBe(false);
    expect(policy.isAllowed('/anything-else')).toBe(false);
    expect(policy.crawlDelaySeconds).toBe(7);
  });

  it('falls back to * group and treats empty Disallow as allow-all', () => {
    const policy = parseRobotsTxt(`
      User-agent: *
      Disallow:
    `);
    expect(policy.isAllowed('/anything')).toBe(true);
    expect(policy.crawlDelaySeconds).toBeNull();
  });

  it('matches Federal Register-shaped paths against its real robots rules', () => {
    const policy = parseRobotsTxt(`
      User-agent: *
      Disallow: /documents/search
      Disallow: /auth/
    `);
    expect(policy.isAllowed('/api/v1/documents.json?conditions%5Bagency_ids%5D%5B%5D=254')).toBe(
      true,
    );
    expect(policy.isAllowed('/documents/search?q=irs')).toBe(false);
  });
});

describe('createRobotPolicyFetcher', () => {
  it('caches per origin until the TTL expires', async () => {
    let nowMs = 0;
    const fetchText = vi.fn(async () => ({
      status: 200,
      text: 'User-agent: *\nDisallow: /private/\n',
    }));
    const getPolicy = createRobotPolicyFetcher(fetchText, { ttlMs: 1000, now: () => nowMs });

    const first = await getPolicy('https://www.federalregister.gov');
    const second = await getPolicy('https://www.federalregister.gov/api/v1/documents.json');
    expect(first.isAllowed('/private/x')).toBe(false);
    expect(second.isAllowed('/private/x')).toBe(false);
    expect(fetchText).toHaveBeenCalledTimes(1);

    nowMs = 2000;
    await getPolicy('https://www.federalregister.gov');
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it('treats a clean 404 robots.txt as allow-all and other errors as fail-closed', async () => {
    const notFound = createRobotPolicyFetcher(async () => ({ status: 404, text: '' }));
    const policy = await notFound('https://example.com');
    expect(policy.isAllowed('/anything')).toBe(true);

    const failing = createRobotPolicyFetcher(async () => ({ status: 503, text: '' }));
    await expect(failing('https://example.com')).rejects.toThrow(/Robots fetch failed.*503/);
  });
});
