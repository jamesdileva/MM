import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Opportunity } from '../shared/opportunity';
import App from './App';

afterEach(() => {
  cleanup();
  delete window.moneyOS;
});

const sampleOpportunity: Opportunity = {
  id: 'test-id',
  title: 'Sample reward',
  description: '',
  category: 'Cashback',
  reward: 25,
  rewardType: 'cash',
  estimatedMinutes: 10,
  difficulty: 1,
  risk: 1,
  country: 'US',
  requirements: '',
  expiration: null,
  url: 'https://example.com/sample',
  source: 'seed',
  tags: [],
  score: null,
  status: 'open',
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
};

describe('App smoke test', () => {
  it('renders the Money OS shell', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Money OS' })).toBeTruthy();
    expect(screen.getByText(/Sprint 3/)).toBeTruthy();
  });

  it('shows bridge-missing fallback outside Electron', () => {
    render(<App />);
    expect(screen.getByText(/Database bridge unavailable/)).toBeTruthy();
  });

  it('lists opportunities returned by the bridge', async () => {
    window.moneyOS = {
      pingDb: async () => ({ initialized: true, schemaVersion: 2 }),
      listOpportunities: async () => [sampleOpportunity],
      searchOpportunities: async () => [sampleOpportunity],
      setOpportunityStatus: async () => null,
      runScrapers: async () => [],
    };
    render(<App />);
    expect(await screen.findByText(/Sample reward/)).toBeTruthy();
    expect(screen.getByText(/Opportunities \(1 loaded\)/)).toBeTruthy();
    expect(screen.getByText(/Local SQLite database ready/)).toBeTruthy();
  });

  it('runs scrapers on refresh click and reports the summary', async () => {
    window.moneyOS = {
      pingDb: async () => ({ initialized: true, schemaVersion: 2 }),
      listOpportunities: async () => [sampleOpportunity],
      searchOpportunities: async () => [sampleOpportunity],
      setOpportunityStatus: async () => null,
      runScrapers: async () => [
        {
          sourceId: 'federal-register',
          startedAt: '2026-12-14T12:00:00.000Z',
          finishedAt: '2026-12-14T12:00:01.000Z',
          fetched: 3,
          inserted: 2,
          duplicates: 1,
          failures: [],
          notModified: false,
          error: null,
        },
      ],
    };
    render(<App />);
    const button = await screen.findByRole('button', { name: /Refresh government notices/ });
    fireEvent.click(button);
    expect(await screen.findByText(/Refreshed: fetched 3, inserted 2, duplicates 1/)).toBeTruthy();
  });
});
