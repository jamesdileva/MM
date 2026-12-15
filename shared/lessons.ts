/** Static local lessons (Sprint 28). Own words; no external fetches. */

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  body: string[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'scoring-explained',
    title: 'How Money OS scoring works',
    minutes: 3,
    body: [
      'Every opportunity gets a v2 score: (reward × probability) ÷ (time × difficulty × risk). Probability starts as a category prior — cashback is near-certain, airdrops are not — and you can override it per item in the details panel.',
      'Risk only counts when a source actually reports it. Items with unspecified risk fall back to the v1 formula instead of being scored as zero, so older items keep ranking honestly.',
      'Estimated hourly value strips difficulty back out: probability-weighted reward per hour. Use score to rank effort-adjusted value, hourly value to sanity-check whether the work pays.',
    ],
  },
  {
    id: 'settlements-safely',
    title: 'Claiming class-action settlements safely',
    minutes: 4,
    body: [
      'Only the court-authorized settlement website for your case is legitimate. If a third-party site offers to "file for you" for a fee, that is a warning sign — filing directly with the administrator is free through the official site or by mail.',
      'Watch deadlines, not headlines: claim, exclusion, and objection deadlines are different dates, and missing the claim deadline usually means no payment even if you are in the class.',
      'Never enter credentials you use elsewhere on settlement sites, and never pay anyone to file. Money OS links you straight to the official page; the action itself is always yours.',
    ],
  },
  {
    id: 'rebates-stacking',
    title: 'Stacking rebates and tax credits',
    minutes: 4,
    body: [
      'Federal incentives often split into two channels: tax credits claimed on your return (for example via IRS Form 5695 for energy upgrades) and point-of-sale or mail-in rebates run by states and utilities. They have different paperwork and deadlines — check both.',
      'Caps are per program and per year, and some rebates require pre-approval or specific certified products. Verify the amount, eligible products, and end dates on the official program page before buying anything.',
      'Money OS tracks stated caps per appliance, but caps across programs are usually alternatives, not additive — the dashboard labels sums as "stated caps" for exactly this reason.',
    ],
  },
  {
    id: 'automation-ethics',
    title: 'Automation with consent (the D7 rule)',
    minutes: 3,
    body: [
      'Money OS automates discovery and guidance: fetching public feeds, deduplicating, scoring, and reminding. It never participates on your behalf — no account creation, no claim submissions, no surveys completed by bots.',
      'Every source is allowlisted only after a robots.txt and terms review recorded in the project worklog. Robots-allowed is a floor, not a permission slip; if a site prohibits automated collection, we skip it even when the page loads fine.',
      'Driver-in-the-loop assists (checklists, deep links, copy packets) are the ceiling: the app prepares, you preview and submit. That keeps your accounts safe and your participation yours.',
    ],
  },
  {
    id: 'dividends-basics',
    title: 'Dividends: ex-date, record date, pay date',
    minutes: 3,
    body: [
      'To receive a dividend you generally must own the shares before the ex-dividend date. Buying on or after that date usually means the seller keeps the payment.',
      'The record date determines who is on the books; the pay date is when cash actually arrives, often weeks later. All three dates are announced in advance by the company.',
      'Track schedules in Money OS paper positions: reminders fire within 7 days of the ex-date, and estimated payouts use your recorded share quantity — simulations, not broker statements.',
    ],
  },
];
