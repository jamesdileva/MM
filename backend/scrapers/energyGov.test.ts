import { describe, expect, it } from 'vitest';
import { parseEnergyUpgrades } from './energyGov';

const FIXTURE_HTML = `
<html><body><main>
<h1>Home Upgrades</h1>
<ul>
  <li>
    <h3>Heat Pump for Heating and Cooling</h3>
    <p>Amount: Tax credit up to $600. May be eligible for a rebate of up to $8,000.</p>
    <p>How to access: Submit IRS Form 5695.</p>
  </li>
  <li>
    <h3>Electric Stove or Oven</h3>
    <p>Amount: Rebate of up to $840 for ENERGY STAR models.</p>
  </li>
  <li>Plain bullet without amounts should be ignored</li>
</ul>
</main></body></html>`;

describe('parseEnergyUpgrades', () => {
  it('extracts one opportunity per appliance with first stated cap and distinct URLs', () => {
    const items = parseEnergyUpgrades(FIXTURE_HTML, 'https://www.energy.gov/save/home-upgrades');
    expect(items).toHaveLength(2);

    expect(items[0].title).toBe('Heat Pump for Heating and Cooling');
    expect(items[0].reward).toBe(600);
    expect(items[0].category).toBe('Government');
    expect(items[0].country).toBe('US');
    expect(String(items[0].url)).toContain('upgrade=heat-pump-for-heating-and-cooling');
    expect(String(items[0].requirements)).toContain('$8,000');

    expect(items[1].title).toBe('Electric Stove or Oven');
    expect(items[1].reward).toBe(840);
    expect(items[1].url).not.toBe(items[0].url);
  });

  it('parses the live USWDS accordion structure (button + aria-controls panel)', () => {
    const html = `
      <html><body>
        <span class="usa-accordion__heading"><button class="usa-accordion__button" aria-controls="acc-1">Air Conditioner (Non-Heat Pump)</button></span>
        <div id="acc-1" class="usa-accordion__content"><p><strong>Amount: </strong>Credit up to $600.</p></div>
        <span class="usa-accordion__heading"><button class="usa-accordion__button" aria-controls="acc-2">Heat Pump Clothes Dryer</button></span>
        <div id="acc-2" class="usa-accordion__content"><p><strong>Amount: </strong>Rebate up to $840.</p></div>
        <span class="usa-accordion__heading"><button class="usa-accordion__button" aria-controls="acc-3">Electric Stove or Oven</button></span>
        <div id="acc-3" class="usa-accordion__content"><p><strong>Amount: </strong>Rebate up to $840.</p></div>
      </body></html>`;
    const items = parseEnergyUpgrades(html, 'https://www.energy.gov/save/home-upgrades');
    expect(items.map((i) => i.title)).toEqual([
      'Air Conditioner (Non-Heat Pump)',
      'Heat Pump Clothes Dryer',
      'Electric Stove or Oven',
    ]);
    expect(items[0].reward).toBe(600);
    expect(items[1].reward).toBe(840);
  });

  it('falls back to heading sections when list items carry no amounts', () => {
    const html = `
      <html><body><main>
        <h3>Air Conditioner</h3><p>Amount: up to $600 credit.</p>
        <h3>Boiler</h3><p>Amount: up to $600 credit.</p>
        <h3>Panel</h3><p>Amount: up to $4,000 rebate.</p>
      </main></body></html>`;
    const items = parseEnergyUpgrades(html, 'https://www.energy.gov/save/home-upgrades');
    expect(items.map((i) => i.title)).toEqual(['Air Conditioner', 'Boiler', 'Panel']);
    expect(items[2].reward).toBe(4000);
  });
});
