export interface RobotRule {
  type: 'allow' | 'disallow';
  pattern: string;
}

export interface RobotPolicy {
  crawlDelaySeconds: number | null;
  /** `path` is pathname + search (what robots patterns match against). */
  isAllowed(path: string): boolean;
}

interface RobotsGroup {
  agents: string[];
  rules: RobotRule[];
  crawlDelaySeconds: number | null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body.split('*').map(escapeRegExp).join('[\\s\\S]*');
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path);
}

function policyFromGroups(groups: RobotsGroup[], userAgentToken: string): RobotPolicy {
  const token = userAgentToken.toLowerCase();
  const specific = groups.filter((g) =>
    g.agents.some((a) => {
      const agent = a.toLowerCase();
      return agent !== '*' && (agent === token || agent.startsWith(token));
    }),
  );
  const selected = specific.length > 0 ? specific : groups.filter((g) => g.agents.includes('*'));
  const rules = selected.flatMap((g) => g.rules);
  const crawlDelaySeconds = selected.find((g) => g.crawlDelaySeconds !== null)
    ?.crawlDelaySeconds ?? null;

  return {
    crawlDelaySeconds,
    isAllowed(path: string): boolean {
      let bestLength = -1;
      let bestType: RobotRule['type'] | null = null;
      for (const rule of rules) {
        if (rule.pattern === '') {
          continue; // empty Disallow means "allow everything" per RFC 9309
        }
        if (!patternMatches(rule.pattern, path)) {
          continue;
        }
        const length = rule.pattern.length;
        if (length > bestLength || (length === bestLength && rule.type === 'allow')) {
          bestLength = length;
          bestType = rule.type;
        }
      }
      return bestType !== 'disallow';
    },
  };
}

/** Parses robots.txt and selects the group matching our UA token (else `*`). */
export function parseRobotsTxt(text: string, userAgentToken = 'MoneyOS'): RobotPolicy {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let currentHasRules = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (line === '') {
      continue;
    }
    const colon = line.indexOf(':');
    if (colon === -1) {
      continue;
    }
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === 'user-agent') {
      if (!current || currentHasRules) {
        current = { agents: [], rules: [], crawlDelaySeconds: null };
        groups.push(current);
        currentHasRules = false;
      }
      current.agents.push(value);
    } else if (current) {
      if (field === 'allow' || field === 'disallow') {
        current.rules.push({ type: field, pattern: value });
        currentHasRules = true;
      } else if (field === 'crawl-delay') {
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          current.crawlDelaySeconds = parsed;
        }
        currentHasRules = true;
      }
    }
  }

  return policyFromGroups(groups, userAgentToken);
}

export interface RobotsFetchResult {
  status: number;
  text: string;
}

export type RobotsFetchText = (url: string) => Promise<RobotsFetchResult>;

export interface RobotPolicyFetcherOptions {
  userAgentToken?: string;
  ttlMs?: number;
  now?: () => number;
}

/**
 * Cached per-origin robots policy fetcher.
 * Fail-closed: a non-200/404 robots fetch throws (caller aborts the run);
 * a clean 404 means "no restrictions" per RFC 9309.
 */
export function createRobotPolicyFetcher(
  fetchText: RobotsFetchText,
  options: RobotPolicyFetcherOptions = {},
): (origin: string) => Promise<RobotPolicy> {
  const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const now = options.now ?? (() => Date.now());
  const token = options.userAgentToken ?? 'MoneyOS';
  const cache = new Map<string, { policy: RobotPolicy; expiresAt: number }>();

  return async (originInput: string): Promise<RobotPolicy> => {
    const origin = new URL(originInput).origin;
    const cached = cache.get(origin);
    if (cached && now() < cached.expiresAt) {
      return cached.policy;
    }

    const response = await fetchText(`${origin}/robots.txt`);
    let policy: RobotPolicy;
    if (response.status === 404) {
      policy = policyFromGroups([], token);
    } else if (response.status >= 200 && response.status < 300) {
      policy = parseRobotsTxt(response.text, token);
    } else {
      throw new Error(`Robots fetch failed for ${origin}: HTTP ${response.status}`);
    }
    cache.set(origin, { policy, expiresAt: now() + ttlMs });
    return policy;
  };
}
