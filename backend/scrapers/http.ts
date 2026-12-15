export const MONEY_OS_USER_AGENT = 'MoneyOS/0.1 (+local-first; respects robots.txt)';

export interface FetchLikeResponse {
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<FetchLikeResponse>;

export class ScraperHttpError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;

  constructor(status: number, url: string, retryAfterMs: number | null) {
    super(
      `HTTP ${status} fetching ${url}` +
        (retryAfterMs !== null ? ` (retry after ${Math.round(retryAfterMs / 1000)}s)` : ''),
    );
    this.name = 'ScraperHttpError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }

  get isRateLimited(): boolean {
    return this.status === 429 || this.status === 503;
  }
}

export interface HttpGetResult {
  status: number;
  text: string;
  finalUrl: string;
  etag: string | null;
  lastModified: string | null;
  notModified: boolean;
}

export interface PoliteHttpClientOptions {
  fetchFn?: FetchLike;
  userAgent?: string;
  /** Floor between requests to the same host (ms). Robots crawl-delay can raise it per request. */
  minIntervalMs?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

function parseRetryAfterMs(header: string | null, nowMs: number): number | null {
  if (!header) {
    return null;
  }
  const seconds = Number(header);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - nowMs) : null;
}

/**
 * Polite GET-only HTTP client: honest UA, per-host serialized rate
 * limiting, conditional GET validators, timeouts, and typed errors
 * for 403/429/5xx so callers stop instead of retry-storming.
 */
export class PoliteHttpClient {
  private readonly fetchFn: FetchLike;
  private readonly userAgent: string;
  private readonly minIntervalMs: number;
  private readonly timeoutMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly lastRequestByHost = new Map<string, number>();
  private readonly queueByHost = new Map<string, Promise<void>>();

  constructor(options: PoliteHttpClientOptions = {}) {
    this.fetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));
    this.userAgent = options.userAgent ?? MONEY_OS_USER_AGENT;
    this.minIntervalMs = options.minIntervalMs ?? 1000;
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.now = options.now ?? (() => Date.now());
  }

  private waitForSlot(host: string, minIntervalMs: number): Promise<void> {
    const previous = this.queueByHost.get(host) ?? Promise.resolve();
    const run = async (): Promise<void> => {
      const last = this.lastRequestByHost.get(host);
      if (last !== undefined) {
        const delay = Math.max(0, minIntervalMs - (this.now() - last));
        if (delay > 0) {
          await this.sleep(delay);
        }
      }
      this.lastRequestByHost.set(host, this.now());
    };
    const current = previous.then(run, run);
    this.queueByHost.set(
      host,
      current.then(
        () => undefined,
        () => undefined,
      ),
    );
    return current;
  }

  async getText(
    url: string,
    options: {
      etag?: string | null;
      lastModified?: string | null;
      minIntervalMs?: number;
    } = {},
  ): Promise<HttpGetResult> {
    const parsed = new URL(url);
    await this.waitForSlot(parsed.host, options.minIntervalMs ?? this.minIntervalMs);

    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json, text/xml, */*;q=0.5',
    };
    if (options.etag) {
      headers['If-None-Match'] = options.etag;
    }
    if (options.lastModified) {
      headers['If-Modified-Since'] = options.lastModified;
    }

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status === 304) {
      return {
        status: 304,
        text: '',
        finalUrl: url,
        etag: response.headers.get('etag') ?? options.etag ?? null,
        lastModified: response.headers.get('last-modified') ?? options.lastModified ?? null,
        notModified: true,
      };
    }
    if (response.status < 200 || response.status >= 300) {
      throw new ScraperHttpError(
        response.status,
        url,
        parseRetryAfterMs(response.headers.get('retry-after'), this.now()),
      );
    }

    return {
      status: response.status,
      text: await response.text(),
      finalUrl: url,
      etag: response.headers.get('etag'),
      lastModified: response.headers.get('last-modified'),
      notModified: false,
    };
  }
}
