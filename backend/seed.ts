import type Database from 'better-sqlite3';
import { normalizeOpportunity, type NormalizeOptions, type RawOpportunityInput } from './normalize';
import { findPossibleDuplicateByTitle, insertOpportunity } from './opportunities';

export interface LoadSummary {
  inserted: number;
  duplicates: number;
  failures: { title: string; error: string }[];
  /** Advisory fuzzy-title matches (inserted anyway; review later). */
  possibleDuplicates: { title: string; similarTo: string; similarity: number }[];
}

export interface LoadOptions extends NormalizeOptions {
  items?: RawOpportunityInput[];
}

/**
 * Sample seed data (Sprint 1 manual source). Illustrative only —
 * amounts/links are placeholders to exercise the pipeline; real
 * sources arrive with the Sprint 3 scraper. Loaded idempotently
 * on app start via loadSeedOpportunities.
 */
export const SEED_OPPORTUNITIES: RawOpportunityInput[] = [
  {
    title: 'Example bank signup bonus',
    description: 'Sample: checking-account signup bonus after qualifying direct deposits.',
    category: 'Signup Bonus',
    reward: 300,
    rewardType: 'cash',
    estimatedMinutes: 45,
    difficulty: 2,
    risk: 1,
    country: 'US',
    requirements: 'Direct deposit; keep account open 90 days',
    expiration: '2027-03-31',
    url: 'https://example.com/bank-bonus',
    tags: ['banking', 'sample'],
  },
  {
    title: 'Example credit card cashback offer',
    description: 'Sample: cashback on everyday spend during the intro period.',
    category: 'Cashback',
    reward_value: 150,
    reward_type: 'cashback',
    estimated_minutes: 20,
    difficulty: 1,
    risk: 1,
    country: 'US',
    requirements: 'Open account and meet minimum spend',
    url: 'https://example.com/card-cashback',
    tags: ['credit-card', 'sample'],
  },
  {
    title: 'Example rewards points program',
    description: 'Sample: earn points for everyday searches and shopping.',
    category: 'Reward Program',
    reward: 5,
    rewardType: 'points',
    estimatedMinutes: 10,
    difficulty: 1,
    risk: 1,
    country: 'US',
    requirements: 'Free account',
    url: 'https://example.com/rewards-program',
    tags: ['points', 'sample'],
  },
  {
    title: 'Example crypto airdrop',
    description: 'Sample: token airdrop for eligible early community members.',
    category: 'Airdrop',
    reward: 50,
    rewardType: 'crypto',
    estimatedMinutes: 30,
    difficulty: 3,
    risk: 4,
    country: '',
    requirements: 'Own wallet; complete community tasks',
    url: 'https://example.com/crypto-airdrop',
    tags: ['crypto', 'sample'],
  },
  {
    title: 'Example paid survey panel',
    description: 'Sample: paid surveys matched to your profile.',
    category: 'Survey',
    reward: 3,
    rewardType: 'cash',
    estimatedMinutes: 15,
    difficulty: 1,
    risk: 1,
    country: 'US',
    requirements: 'Free account',
    url: 'https://example.com/survey-panel',
    tags: ['surveys', 'sample'],
  },
  {
    title: 'Example referral bonus',
    description: 'Sample: bonus when a referred friend completes signup.',
    category: 'Referral',
    reward: 25,
    rewardType: 'cash',
    estimatedMinutes: 10,
    difficulty: 1,
    risk: 1,
    country: 'US',
    requirements: 'Friend must be new to the service',
    url: 'https://example.com/referral-bonus',
    tags: ['referral', 'sample'],
  },
  {
    title: 'Example class action settlement',
    description: 'Sample: settlement claim for affected customers.',
    category: 'Class Action',
    reward: 40,
    rewardType: 'cash',
    estimatedMinutes: 20,
    difficulty: 3,
    risk: 2,
    country: 'US',
    requirements: 'Must have purchased the affected product',
    expiration: '2026-09-30',
    url: 'https://example.com/class-action',
    tags: ['legal', 'sample'],
  },
  {
    title: 'Example product refund program',
    description: 'Sample: refund for a recalled product, no receipt required.',
    category: 'Refund',
    reward: 20,
    rewardType: 'cash',
    estimatedMinutes: 15,
    difficulty: 2,
    risk: 1,
    country: 'US',
    requirements: 'Ownership of affected product',
    url: 'https://example.com/refund-program',
    tags: ['refund', 'sample'],
  },
  {
    title: 'Beginner guide: claim class-action settlements safely',
    description:
      'Sample content topic (blog/SEO): how settlement claims work, deadlines, and avoiding third-party filers.',
    category: 'Content',
    reward: 50,
    rewardType: 'cash',
    estimatedMinutes: 180,
    difficulty: 2,
    risk: 2,
    country: 'US',
    requirements: 'Platform: blog; research official settlement sites first',
    url: 'https://example.com/content-settlement-guide',
    tags: ['content', 'blog', 'seo', 'sample'],
  },
  {
    title: 'Steam sale weekends: best deals under $20 this week',
    description:
      'Sample content topic (short-form video): weekly Steam specials roundup from tracked expiries.',
    category: 'Content',
    reward: 30,
    rewardType: 'cash',
    estimatedMinutes: 60,
    difficulty: 1,
    risk: 2,
    country: 'US',
    requirements: 'Platform: short-form video; screen capture of store pages you own',
    url: 'https://example.com/content-steam-deals',
    tags: ['content', 'short-form', 'gaming', 'sample'],
  },
  {
    title: 'Stacking home energy rebates: federal + state incentives',
    description:
      'Sample content topic (blog/SEO): combining federal tax credits with state rebate programs.',
    category: 'Content',
    reward: 80,
    rewardType: 'cash',
    estimatedMinutes: 240,
    difficulty: 3,
    risk: 2,
    country: 'US',
    requirements: 'Platform: blog; verify amounts on Energy.gov before publishing',
    url: 'https://example.com/content-energy-rebates',
    tags: ['content', 'blog', 'seo', 'energy', 'sample'],
  },
  {
    title: 'Benefits eligibility myths vs facts (60-second checks)',
    description:
      'Sample content topic (short-form video): fast myth-busting shorts sourced from USA.gov program pages.',
    category: 'Content',
    reward: 40,
    rewardType: 'cash',
    estimatedMinutes: 120,
    difficulty: 2,
    risk: 3,
    country: 'US',
    requirements: 'Platform: short-form video; cite official program pages on screen',
    url: 'https://example.com/content-benefits-myths',
    tags: ['content', 'short-form', 'benefits', 'sample'],
  },
];

/**
 * Normalizes and inserts each raw item. Per-item failures are
 * collected (not thrown) so one bad record never blocks the rest.
 * Re-running is idempotent: known items count as duplicates.
 */
export function loadOpportunities(
  db: Database.Database,
  items: RawOpportunityInput[],
  options: NormalizeOptions = {},
): LoadSummary {
  const summary: LoadSummary = {
    inserted: 0,
    duplicates: 0,
    failures: [],
    possibleDuplicates: [],
  };
  for (const item of items) {
    try {
      const normalized = normalizeOpportunity(item, options);
      const result = insertOpportunity(db, normalized);
      if (result.outcome === 'inserted') {
        summary.inserted += 1;
        const possible = findPossibleDuplicateByTitle(
          db,
          result.id,
          normalized.source,
          normalized.title,
        );
        if (possible) {
          summary.possibleDuplicates.push({
            title: normalized.title,
            similarTo: possible.opportunity.title,
            similarity: possible.similarity,
          });
        }
      } else {
        summary.duplicates += 1;
      }
    } catch (err) {
      const title =
        item && typeof item.title === 'string' && item.title.trim() !== ''
          ? item.title.trim()
          : '(missing title)';
      summary.failures.push({
        title,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return summary;
}

export function loadSeedOpportunities(
  db: Database.Database,
  options: LoadOptions = {},
): LoadSummary {
  const { items = SEED_OPPORTUNITIES, ...normalizeOptions } = options;
  return loadOpportunities(db, items, { source: 'seed', ...normalizeOptions });
}

/** Manual import path: parses a JSON array, then loads like the seed. */
export function loadOpportunitiesFromJson(
  db: Database.Database,
  jsonText: string,
  options: NormalizeOptions = {},
): LoadSummary {
  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error('Opportunity JSON must be an array');
  }
  return loadOpportunities(db, parsed as RawOpportunityInput[], options);
}
