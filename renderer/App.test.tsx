import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpportunityFilter } from '../shared/ipc';
import type { Opportunity } from '../shared/opportunity';
import App from './App';

afterEach(() => {
  cleanup();
  delete window.moneyOS;
});

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

function sample(overrides: Partial<Opportunity>): Opportunity {
  return {
    id: 'id',
    title: 'Item',
    description: '',
    category: 'Cashback',
    reward: 100,
    rewardType: 'cash',
    estimatedMinutes: 20,
    difficulty: 2,
    risk: 1,
    country: 'US',
    requirements: '',
    expiration: null,
    url: 'https://example.com/offer',
    source: 'seed',
    tags: ['card'],
    probability: null,
    score: 2.5,
    status: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

const quick = sample({
  id: 'quick',
  title: 'Quick card cashback',
  description: 'Everyday card bonus description',
  reward: 100,
  score: 2.5,
  expiration: daysFromNow(6),
});
const big = sample({
  id: 'big',
  title: 'Slow bank bonus',
  description: 'Big deposit bonus',
  category: 'Signup Bonus',
  reward: 300,
  estimatedMinutes: 120,
  difficulty: 3,
  score: 0.83,
  expiration: daysFromNow(90),
  createdAt: new Date(Date.now() - 86400000).toISOString(),
});
const mystery = sample({
  id: 'mystery',
  title: 'Mystery survey',
  category: 'Survey',
  reward: 10,
  estimatedMinutes: 0,
  difficulty: 0,
  risk: 0,
  score: null,
  source: 'manual',
});
const done = sample({
  id: 'done',
  title: 'Finished cashback',
  reward: 50,
  score: 5,
  status: 'completed',
});

const dataset = [quick, big, mystery, done];

function fakeSearch(filter: OpportunityFilter): Opportunity[] {
  let items = dataset;
  if (filter.status) {
    items = items.filter((o) => o.status === filter.status);
  }
  if (filter.keyword) {
    const kw = filter.keyword.toLowerCase();
    items = items.filter((o) => o.title.toLowerCase().includes(kw));
  }
  if (filter.category) {
    items = items.filter((o) => o.category.toLowerCase() === filter.category?.toLowerCase());
  }
  return items;
}

function installBridge(overrides: Partial<NonNullable<typeof window.moneyOS>> = {}) {
  const searchOpportunities = vi.fn(async (filter: OpportunityFilter) => fakeSearch(filter));
  const setOpportunityStatus = vi.fn(async () => null);
  const runScrapers = vi.fn(async () => []);
  window.moneyOS = {
    pingDb: async () => ({ initialized: true, schemaVersion: 3 }),
    listOpportunities: async () => dataset,
    searchOpportunities,
    setOpportunityStatus,
    setOpportunityProbability: async () => null,
    runScrapers,
    getSettings: async () => ({
      theme: 'dark',
      country: '',
      currency: 'USD',
      scraperFrequency: 'manual',
      notificationsEnabled: true,
      llmEnabled: false,
      llmModel: 'llama3.1:8b',
    }),
    setSettings: async () => ({
      theme: 'dark',
      country: '',
      currency: 'USD',
      scraperFrequency: 'manual',
      notificationsEnabled: true,
      llmEnabled: false,
      llmModel: 'llama3.1:8b',
    }),
    listScrapers: async () => [],
    setSourceEnabled: async () => [],
    getSchedulerStatus: async () => ({
      frequency: 'manual',
      running: false,
      nextRunAt: null,
      lastRunAt: null,
    }),
    exportDatabaseBackup: async () => ({ cancelled: true }),
    exportOpportunitiesJson: async () => ({ cancelled: true }),
    importOpportunitiesJson: async () => ({ cancelled: true }),
    getTrends: async () => ({ clusters: [], candidates: [] }),
    createContentCandidate: async () => ({ inserted: 1, duplicates: 0, failures: [] }),
    listMarketWatches: async () => [],
    addMarketWatch: async () => [],
    removeMarketWatch: async () => false,
    refreshMarketData: async () => ({ recorded: 0, errors: [] }),
    listPortfolio: async () => [],
    addPaperPosition: async () => [],
    removePaperPosition: async () => false,
    listDividends: async () => [],
    listIncome: async () => [],
    addIncome: async () => null as never,
    deleteIncome: async () => false,
    recordIncomeFromOpportunity: async () => null as never,
    getKnowledgeGraph: async () => ({ nodes: [], edges: [] }),
    getGraphEntity: async () => null as never,
    askAssistant: async () => ({ intent: 'help', answer: '', results: [] }),
    askAssistantLlm: async () => ({ intent: 'llm', answer: '', results: [] }),
    getLlmStatus: async () => ({
      enabled: false,
      model: 'llama3.1:8b',
      reachable: false,
      models: [],
    }),
    getTodayBriefing: async () => ({
      newLast7Days: 0,
      expiringSoon7Days: 0,
      topRecommendationTitle: null,
      incomeThisMonth: 0,
    }),
    addDividend: async () => [],
    listMarketplaceItems: async () => [],
    createMarketplaceItem: async () => null as never,
    updateMarketplaceStatus: async () => null,
    updateMarketplacePrices: async () => null,
    deleteMarketplaceItem: async () => false,
    importSoldComps: async () => ({
      cancelled: true,
      parsed: 0,
      skipped: 0,
      matched: [],
      unmatched: 0,
    }),
    getRecommendations: async () => ({ recommendations: [], trends: [] }),
    listPossibleDuplicates: async () => [],
    dismissPossibleDuplicate: async () => [],
    getAnalytics: async () => ({
      total: 0,
      open: 0,
      completed: 0,
      ignored: 0,
      favorites: 0,
      scored: 0,
      potentialReward: 0,
      avgHourlyValue: null,
      completionRate: 0,
      avgTimeToCompleteDays: null,
      addedLast7Days: 0,
      addedPrior7Days: 0,
      byCategory: [],
      bySource: [],
      addedByWeek: [],
      expiringSoon: [],
    }),
    ...overrides,
  };
  return { searchOpportunities, setOpportunityStatus, runScrapers };
}

describe('Money OS dashboard', () => {
  it('renders sections, stats, and the feed from bridge search results', async () => {
    installBridge();
    render(<App />);

    expect(await screen.findByText(/Opportunities \(3 shown\)/)).toBeTruthy();
    for (const heading of [
      "Today's Best",
      'Highest Reward',
      'Quickest Money',
      'Expiring Soon',
      'Recently Added',
      'Completed',
      'Content Opportunities',
    ]) {
      expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    }
    const stats = screen.getByLabelText('Statistics');
    expect(within(stats).getByText('$410')).toBeTruthy();
    expect(within(stats).getByText('Open rewards (stated caps)')).toBeTruthy();
    expect(screen.getByText(/Local SQLite database ready/)).toBeTruthy();
  });

  it('filters the feed by keyword through the bridge', async () => {
    const { searchOpportunities } = installBridge();
    render(<App />);
    await screen.findByText(/Opportunities \(3 shown\)/);

    fireEvent.change(screen.getByPlaceholderText(/Title, description, tag/), {
      target: { value: 'nomatchxyz' },
    });
    expect(await screen.findByText(/No opportunities match/)).toBeTruthy();
    expect(searchOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: 'nomatchxyz' }),
    );
  });

  it('opens details on card click and closes them again', async () => {
    installBridge();
    render(<App />);
    const titleButtons = await screen.findAllByRole('button', { name: 'Quick card cashback' });
    fireEvent.click(titleButtons[0]);

    expect(await screen.findByText('Everyday card bonus description')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open official page/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByText('Everyday card bonus description')).toBeNull());
  });

  it('sets a per-item probability from the details panel', async () => {
    const setOpportunityProbability = vi.fn(async () => null);
    installBridge({ setOpportunityProbability });
    render(<App />);
    const titleButtons = await screen.findAllByRole('button', { name: 'Quick card cashback' });
    fireEvent.click(titleButtons[0]);
    const select = await screen.findByLabelText('Your probability');
    fireEvent.change(select, { target: { value: '0.25' } });
    await waitFor(() => expect(setOpportunityProbability).toHaveBeenCalledWith('quick', 0.25));
  });

  it('changes status through the bridge and reloads', async () => {
    const { searchOpportunities, setOpportunityStatus } = installBridge();
    render(<App />);
    await screen.findByText(/Opportunities \(3 shown\)/);
    const callsBefore = searchOpportunities.mock.calls.length;

    const favoriteButtons = screen.getAllByRole('button', { name: 'Favorite' });
    fireEvent.click(favoriteButtons[0]);

    await waitFor(() => expect(setOpportunityStatus).toHaveBeenCalled());
    expect(setOpportunityStatus).toHaveBeenCalledWith(expect.any(String), 'favorite');
    await waitFor(() => expect(searchOpportunities.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it('runs scrapers on refresh click and reports the summary', async () => {
    const runScrapers = vi.fn(async () => [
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
    ]);
    installBridge({ runScrapers });
    render(<App />);
    const button = await screen.findByRole('button', { name: /Refresh government notices/ });
    fireEvent.click(button);
    expect(await screen.findByText(/Refreshed: fetched 3, inserted 2, duplicates 1/)).toBeTruthy();
  });

  it('applies and persists a theme change', async () => {
    const setSettings = vi.fn(
      async (partial: Partial<import('../shared/settings').AppSettings>) => ({
        theme: 'dark' as const,
        country: '',
        currency: 'USD',
        scraperFrequency: 'manual' as const,
        notificationsEnabled: true,
        llmEnabled: false,
        llmModel: 'llama3.1:8b',
        ...partial,
      }),
    );
    installBridge({ setSettings });
    render(<App />);
    const themeSelect = await screen.findByLabelText('Theme');
    fireEvent.change(themeSelect, { target: { value: 'light' } });
    await waitFor(() => expect(setSettings).toHaveBeenCalledWith({ theme: 'light' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
    delete document.documentElement.dataset.theme;
  });

  it('persists turning notifications off', async () => {
    const setSettings = vi.fn(
      async (partial: Partial<import('../shared/settings').AppSettings>) => ({
        theme: 'dark' as const,
        country: '',
        currency: 'USD',
        scraperFrequency: 'manual' as const,
        notificationsEnabled: true,
        llmEnabled: false,
        llmModel: 'llama3.1:8b',
        ...partial,
      }),
    );
    installBridge({ setSettings });
    render(<App />);
    const toggle = await screen.findByLabelText(/Notifications/);
    fireEvent.click(toggle);
    await waitFor(() => expect(setSettings).toHaveBeenCalledWith({ notificationsEnabled: false }));
  });

  it('reports a database backup path from the settings panel', async () => {
    installBridge({
      exportDatabaseBackup: async () => ({ cancelled: false, path: 'C:\\backups\\money-os.db' }),
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Backup database/ }));
    expect(await screen.findByText(/Database backup saved to/)).toBeTruthy();
  });

  it('lists sources with last-run info and toggles them through the bridge', async () => {
    const enabledSteam = {
      id: 'steam-specials',
      name: 'Steam specials',
      homepageUrl: 'https://store.steampowered.com',
      enabled: true,
      lastRunAt: '2026-12-14T12:00:00.000Z',
      lastInserted: 10,
      lastError: null,
    };
    const setSourceEnabled = vi.fn(async () => [{ ...enabledSteam, enabled: true }]);
    installBridge({
      listScrapers: async () => [
        {
          id: 'federal-register',
          name: 'Federal Register (IRS)',
          homepageUrl: 'https://www.federalregister.gov',
          enabled: true,
          lastRunAt: '2026-12-14T10:00:00.000Z',
          lastInserted: 5,
          lastError: null,
        },
        { ...enabledSteam, enabled: false, lastRunAt: null, lastInserted: null },
      ],
      setSourceEnabled,
      getSchedulerStatus: async () => ({
        frequency: 'hourly',
        running: false,
        nextRunAt: '2026-12-14T13:00:00.000Z',
        lastRunAt: '2026-12-14T12:00:00.000Z',
      }),
    });
    render(<App />);
    expect(await screen.findByText(/Federal Register \(IRS\)/)).toBeTruthy();
    expect(screen.getByText(/Last run 2026-12-14 · \+5 new/)).toBeTruthy();
    expect(screen.getByText(/Next scheduled refresh:/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Steam specials/));
    await waitFor(() => expect(setSourceEnabled).toHaveBeenCalledWith('steam-specials', true));
  });

  it('renders analytics categories and completion stats', async () => {
    installBridge({
      getRecommendations: async () => ({ recommendations: [], trends: [] }),
      listPossibleDuplicates: async () => [],
      dismissPossibleDuplicate: async () => [],
      getAnalytics: async () => ({
        total: 4,
        open: 3,
        completed: 1,
        ignored: 0,
        favorites: 0,
        scored: 3,
        potentialReward: 410,
        avgHourlyValue: 202.5,
        completionRate: 0.25,
        avgTimeToCompleteDays: 7.5,
        addedLast7Days: 1,
        addedPrior7Days: 0,
        byCategory: [
          {
            category: 'Cashback',
            total: 2,
            open: 1,
            completed: 1,
            completionRate: 0.5,
            rewardSum: 150,
            avgScore: 2.25,
            avgHourlyValue: 270,
          },
        ],
        bySource: [],
        addedByWeek: [{ weekStart: '2026-12-14', count: 1 }],
        expiringSoon: [],
      }),
    });
    render(<App />);
    const analyticsPanel = await screen.findByLabelText('Analytics');
    expect(within(analyticsPanel).getByText('Cashback')).toBeTruthy();
    expect(within(analyticsPanel).getByText(/50% done/)).toBeTruthy();
    expect(within(analyticsPanel).getByText('7.5d')).toBeTruthy();
  });

  it('renders recommendations with reasons and dismisses possible duplicates', async () => {
    const dismissPossibleDuplicate = vi.fn(async () => []);
    installBridge({
      getRecommendations: async () => ({
        recommendations: [{ opportunity: quick, reasons: ['High score 2.25', 'Expires in 2d'] }],
        trends: [{ category: 'Cashback', last7Days: 3, prior7Days: 1, delta: 2 }],
      }),
      listPossibleDuplicates: async () => [
        {
          fingerprint: 'a-id|b-id',
          firstId: 'a-id',
          firstTitle: 'Automatic Enrollment Requirements',
          secondId: 'b-id',
          secondTitle: 'Automatic Enrollment Requirements',
          similarity: 1,
        },
      ],
      dismissPossibleDuplicate,
    });
    render(<App />);
    expect(await screen.findByText('High score 2.25')).toBeTruthy();
    expect(
      screen.getByText((_content, element) =>
        element?.tagName === 'LI'
          ? (element.textContent?.includes('Cashback +2 this week') ?? false)
          : false,
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(dismissPossibleDuplicate).toHaveBeenCalledWith('a-id|b-id'));
  });

  it('adds a trending content candidate through the bridge', async () => {
    const candidate = {
      key: 'rebates',
      title: "Rebates: what's new this week",
      description: '4 tracked opportunities mention "rebates".',
      tags: ['content', 'trend', 'rebates'],
      evidenceCount: 4,
      delta: 2,
    };
    const createContentCandidate = vi.fn(async () => ({
      inserted: 1,
      duplicates: 0,
      failures: [],
    }));
    installBridge({
      getTrends: async () => ({
        clusters: [
          {
            key: 'rebates',
            label: 'rebates',
            kind: 'tag' as const,
            itemCount: 4,
            last7Days: 3,
            prior7Days: 1,
            delta: 2,
          },
        ],
        candidates: [candidate],
      }),
      createContentCandidate,
    });
    render(<App />);
    expect(await screen.findByText(/rebates: what's new this week/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add topic' }));
    await waitFor(() =>
      expect(createContentCandidate).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'rebates' }),
      ),
    );
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Added' }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
  });

  it('renders marketplace profit and adds a watch through the bridge', async () => {
    const watched = {
      id: 'm1',
      title: 'Retro console',
      platform: 'ebay' as const,
      url: '',
      askingPrice: 100,
      marketPrice: 200,
      buyShipping: 10,
      sellShipping: 5,
      feePercent: 13.6,
      fixedFee: 0.4,
      otherCosts: 0,
      expiresAt: null,
      status: 'watching' as const,
      notes: '',
      createdAt: '2026-12-13T00:00:00.000Z',
      updatedAt: '2026-12-13T00:00:00.000Z',
    };
    const createMarketplaceItem = vi.fn(async () => watched);
    installBridge({
      listMarketplaceItems: async () => [watched],
      createMarketplaceItem,
    });
    render(<App />);

    const panel = await screen.findByLabelText('Marketplace watchlist');
    expect(within(panel).getByText(/Net \$57\.40/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Listing title'), {
      target: { value: 'Another console' },
    });
    fireEvent.change(screen.getByLabelText(/Asking price/), {
      target: { value: '80' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add watch' }));
    await waitFor(() =>
      expect(createMarketplaceItem).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Another console', askingPrice: 80, platform: 'ebay' }),
      ),
    );
  });

  it('imports sold comps through the bridge and reports matches', async () => {
    const importSoldComps = vi.fn(async () => ({
      cancelled: false,
      parsed: 12,
      skipped: 1,
      matched: [{ itemId: 'm1', title: 'Retro console', medianPrice: 200, compCount: 3 }],
      unmatched: 0,
    }));
    installBridge({ importSoldComps });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Import sold comps/ }));
    expect(await screen.findByText(/Comps: parsed 12, skipped 1, matched 1 watch/)).toBeTruthy();
  });

  it('renders market watches and refreshes through the bridge', async () => {
    const refreshMarketData = vi.fn(async () => ({ recorded: 3, errors: [] }));
    installBridge({
      listMarketWatches: async () => [
        {
          id: 'w1',
          symbol: 'BTC',
          kind: 'crypto' as const,
          label: 'Bitcoin',
          createdAt: '2026-12-14T00:00:00.000Z',
          latestValue: 50000,
          latestUnit: 'USD',
          latestObservedAt: '2026-12-14T12:00:00.000Z',
        },
      ],
      refreshMarketData,
    });
    render(<App />);
    expect(await screen.findByText(/\$50,000/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh market data' }));
    expect(await screen.findByText(/Recorded 3 snapshot/)).toBeTruthy();
    expect(refreshMarketData).toHaveBeenCalled();
  });

  it('renders paper positions with gain and allocation', async () => {
    installBridge({
      listPortfolio: async () => [
        {
          id: 'p1',
          watchId: 'w1',
          symbol: 'BTC',
          kind: 'crypto' as const,
          quantity: 2,
          avgCost: 40000,
          createdAt: '2026-12-13T00:00:00.000Z',
          updatedAt: '2026-12-13T00:00:00.000Z',
          latestValue: 50000,
          currentValue: 100000,
          costBasis: 80000,
          gainLoss: 20000,
          gainPct: 0.25,
          allocationPct: 1,
        },
      ],
      listDividends: async () => [
        {
          id: 'd1',
          symbol: 'BTC',
          exDate: '2026-12-17',
          payDate: '2026-12-20',
          amountPerShare: 2.5,
          createdAt: '2026-12-14T00:00:00.000Z',
        },
      ],
    });
    render(<App />);
    const portfolioPanel = await screen.findByLabelText('Paper portfolio');
    expect(within(portfolioPanel).getByText(/\+25\.0%/)).toBeTruthy();
    expect(within(portfolioPanel).getByText(/100% of priced portfolio/)).toBeTruthy();
    expect(within(portfolioPanel).getByText(/ex 2026-12-17/)).toBeTruthy();
  });

  it('adds income and records income from a completed opportunity', async () => {
    const dummyEntry = {
      id: 'i-new',
      amount: 40,
      currency: 'USD',
      label: 'Rebate received',
      category: 'Other',
      opportunityId: null,
      occurredAt: '2026-12-14',
      notes: '',
      createdAt: '2026-12-14T00:00:00.000Z',
    };
    const addIncome = vi.fn(async () => dummyEntry);
    const recordIncomeFromOpportunity = vi.fn(async () => dummyEntry);
    installBridge({
      listIncome: async () => [
        {
          id: 'i1',
          amount: 25,
          currency: 'USD',
          label: 'Survey payout',
          category: 'Survey',
          opportunityId: null,
          occurredAt: '2026-12-14',
          notes: '',
          createdAt: '2026-12-14T00:00:00.000Z',
        },
      ],
      addIncome,
      recordIncomeFromOpportunity,
    });
    render(<App />);
    expect(await screen.findByText('Survey payout')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Amount ($)'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Rebate received' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add income' }));
    await waitFor(() =>
      expect(addIncome).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 40, label: 'Rebate received' }),
      ),
    );

    const doneButtons = await screen.findAllByRole('button', { name: 'Finished cashback' });
    fireEvent.click(doneButtons[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Record income/ }));
    await waitFor(() => expect(recordIncomeFromOpportunity).toHaveBeenCalledWith('done'));
  });

  it('explores the knowledge graph and renders lessons', async () => {
    const getGraphEntity = vi.fn(async () => ({
      node: { id: 'category:cashback', kind: 'category' as const, label: 'Cashback', count: 2 },
      opportunities: [quick],
      related: [{ id: 'tag:rebates', kind: 'tag' as const, label: 'rebates', count: 2 }],
    }));
    installBridge({
      getKnowledgeGraph: async () => ({
        nodes: [
          { id: 'category:cashback', kind: 'category' as const, label: 'Cashback', count: 2 },
          { id: 'tag:rebates', kind: 'tag' as const, label: 'rebates', count: 2 },
        ],
        edges: [{ source: 'category:cashback', target: 'tag:rebates', weight: 2 }],
      }),
      getGraphEntity,
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Cashback/ }));
    await waitFor(() => expect(getGraphEntity).toHaveBeenCalledWith('category:cashback'));
    expect(await screen.findByText('rebates (2)')).toBeTruthy();
    expect(screen.getByText('Learning center')).toBeTruthy();
    expect(screen.getByText('How Money OS scoring works')).toBeTruthy();
  });

  it('asks the assistant and opens a result', async () => {
    const askAssistant = vi.fn(async () => ({
      intent: 'expiring',
      answer: '1 open item(s) expire within 7 days: Quick cashback card.',
      results: [{ id: 'quick', title: 'Quick card cashback' }],
    }));
    installBridge({
      askAssistant,
      askAssistantLlm: async () => ({ intent: 'llm', answer: '', results: [] }),
      getLlmStatus: async () => ({
        enabled: false,
        model: 'llama3.1:8b',
        reachable: false,
        models: [],
      }),
      getTodayBriefing: async () => ({
        newLast7Days: 3,
        expiringSoon7Days: 1,
        topRecommendationTitle: 'Quick card cashback',
        incomeThisMonth: 25,
      }),
    });
    render(<App />);
    expect(await screen.findByText(/Top pick: Quick card cashback/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Ask about your data/), {
      target: { value: 'what is expiring?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/expire within 7 days/)).toBeTruthy();
    expect(askAssistant).toHaveBeenCalledWith('what is expiring?');
  });

  it('toggles the local LLM on and asks it for best offers', async () => {
    const askAssistantLlm = vi.fn(async () => ({
      intent: 'llm',
      answer: 'Best now: Quick card cashback — top score and expiring soon.',
      results: [{ id: 'quick', title: 'Quick card cashback' }],
      mode: 'llm' as const,
      model: 'llama3.1:8b',
    }));
    const setSettings = vi.fn(
      async (partial: Partial<import('../shared/settings').AppSettings>) => ({
        theme: 'dark' as const,
        country: '',
        currency: 'USD',
        scraperFrequency: 'manual' as const,
        notificationsEnabled: true,
        llmEnabled: false,
        llmModel: 'llama3.1:8b',
        ...partial,
      }),
    );
    installBridge({
      askAssistantLlm,
      setSettings,
      getLlmStatus: async () => ({
        enabled: true,
        model: 'llama3.1:8b',
        reachable: true,
        models: ['llama3.1:8b'],
      }),
      getSettings: async () => ({
        theme: 'dark' as const,
        country: '',
        currency: 'USD',
        scraperFrequency: 'manual' as const,
        notificationsEnabled: true,
        llmEnabled: true,
        llmModel: 'llama3.1:8b',
      }),
    });
    render(<App />);
    expect(await screen.findByText(/Ollama reachable/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Ask about your data/), {
      target: { value: 'show best offers' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/Ollama · llama3\.1:8b/)).toBeTruthy();
    expect(askAssistantLlm).toHaveBeenCalledWith('show best offers');
  });

  it('shows bridge-missing fallback outside Electron', async () => {
    render(<App />);
    expect(await screen.findByText(/Database bridge unavailable/)).toBeTruthy();
    const refreshButton = screen.getByRole('button', {
      name: /Refresh government notices/,
    }) as HTMLButtonElement;
    expect(refreshButton.disabled).toBe(true);
  });
});
