import { describe, expect, it, vi } from 'vitest';
import { PoliteHttpClient, ScraperHttpError, type FetchLike } from './http';

function fakeResponse(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): Awaited<ReturnType<FetchLike>> {
  return {
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    text: async () => body,
  };
}

describe('PoliteHttpClient', () => {
  it('sends an honest UA + conditional validators and returns body/validators', async () => {
    const fetchFn = vi.fn<FetchLike>(async () =>
      fakeResponse(200, '{"ok":true}', { etag: '"v1"' }),
    );
    const client = new PoliteHttpClient({ fetchFn });
    const result = await client.getText('https://www.federalregister.gov/api/v1/documents.json', {
      etag: '"v0"',
      lastModified: 'Wed, 01 Jan 2026 00:00:00 GMT',
    });
    expect(result.notModified).toBe(false);
    expect(result.text).toBe('{"ok":true}');
    expect(result.etag).toBe('"v1"');
    const init = fetchFn.mock.calls[0][1];
    expect(init?.headers?.['User-Agent']).toMatch(/^MoneyOS\/0\.1/);
    expect(init?.headers?.['If-None-Match']).toBe('"v0"');
    expect(init?.headers?.['If-Modified-Since']).toBe('Wed, 01 Jan 2026 00:00:00 GMT');
    expect(init?.method).toBe('GET');
  });

  it('maps 304 to notModified without throwing', async () => {
    const fetchFn = vi.fn(async () => fakeResponse(304, ''));
    const client = new PoliteHttpClient({ fetchFn });
    const result = await client.getText('https://example.com/feed', { etag: '"v1"' });
    expect(result.notModified).toBe(true);
    expect(result.text).toBe('');
  });

  it('throws a typed error with Retry-After on 429', async () => {
    const fetchFn = vi.fn(async () => fakeResponse(429, 'slow down', { 'retry-after': '12' }));
    const client = new PoliteHttpClient({ fetchFn });
    const error = await client.getText('https://example.com/feed').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ScraperHttpError);
    if (!(error instanceof ScraperHttpError)) {
      throw new Error('expected ScraperHttpError');
    }
    expect(error.status).toBe(429);
    expect(error.isRateLimited).toBe(true);
    expect(error.retryAfterMs).toBe(12000);
  });

  it('rate-limits per host (second same-host call waits the floor, other host does not)', async () => {
    let nowMs = 0;
    const delays: number[] = [];
    const fetchFn = vi.fn(async () => fakeResponse(200, 'ok'));
    const client = new PoliteHttpClient({
      fetchFn,
      minIntervalMs: 1000,
      now: () => nowMs,
      sleep: async (ms) => {
        delays.push(ms);
        nowMs += ms;
      },
    });

    await client.getText('https://a.example/one');
    await client.getText('https://b.example/one');
    await client.getText('https://a.example/two', { minIntervalMs: 5000 });

    expect(delays).toEqual([5000]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});
