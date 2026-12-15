import { describe, expect, it } from 'vitest';
import { parseSteamSpecials } from './steam';

/** Shape verified live 2026-12-14 against /api/featuredcategories/. */
const FIXTURE_PAYLOAD = {
  specials: {
    id: 'specials',
    items: [
      {
        id: 5275590,
        type: 0,
        name: 'Dirt Town',
        discounted: true,
        discount_percent: 20,
        original_price: 2499,
        final_price: 1999,
        currency: 'USD',
        discount_expiration: 1797616835,
      },
      {
        id: 999,
        type: 0,
        name: 'Freebie Game',
        discounted: false,
        discount_percent: 0,
        original_price: 0,
        final_price: 0,
        currency: 'USD',
      },
      { name: 'Missing id should be skipped' },
    ],
  },
};

describe('parseSteamSpecials', () => {
  it('maps specials with savings, expiry, and app URLs', () => {
    const items = parseSteamSpecials(FIXTURE_PAYLOAD);
    expect(items).toHaveLength(2);

    expect(items[0].title).toBe('Dirt Town');
    expect(items[0].reward).toBeCloseTo(5);
    expect(items[0].rewardType).toBe('cash');
    expect(items[0].url).toBe('https://store.steampowered.com/app/5275590/');
    expect(items[0].expiration).toBe(new Date(1797616835 * 1000).toISOString());
    expect(items[0].description).toContain('20% off');

    expect(items[1].rewardType).toBe('information');
  });

  it('throws on a payload without specials.items', () => {
    expect(() => parseSteamSpecials({})).toThrow(/specials\.items/);
    expect(() => parseSteamSpecials(null)).toThrow(/specials\.items/);
  });
});
