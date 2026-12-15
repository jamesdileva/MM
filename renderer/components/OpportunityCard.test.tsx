import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Opportunity } from '../../shared/opportunity';
import OpportunityCard from './OpportunityCard';

afterEach(cleanup);

const sample: Opportunity = {
  id: 'abc',
  title: 'Quick card cashback',
  description: 'Everyday card bonus',
  category: 'Cashback',
  reward: 100,
  rewardType: 'cash',
  estimatedMinutes: 20,
  difficulty: 2,
  risk: 1,
  country: 'US',
  requirements: '',
  expiration: '2999-01-01',
  url: 'https://example.com/offer',
  source: 'seed',
  tags: ['card'],
  probability: null,
  score: 2.5,
  status: 'open',
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
};

describe('OpportunityCard', () => {
  it('renders reward, score, time, difficulty, and expiration', () => {
    render(<OpportunityCard opportunity={sample} onSelect={() => undefined} />);
    expect(screen.getByText('$100')).toBeTruthy();
    expect(screen.getByText('Score 2.50')).toBeTruthy();
    expect(screen.getByText('~$270/hr')).toBeTruthy();
    expect(screen.getByText('20 min')).toBeTruthy();
    expect(screen.getByText('2/5')).toBeTruthy();
  });

  it('calls onSelect from the title button and onStatusChange from Favorite', () => {
    const onSelect = vi.fn();
    const onStatusChange = vi.fn();
    render(
      <OpportunityCard opportunity={sample} onSelect={onSelect} onStatusChange={onStatusChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quick card cashback' }));
    expect(onSelect).toHaveBeenCalledWith(sample);

    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
    expect(onStatusChange).toHaveBeenCalledWith('abc', 'favorite');
  });

  it('hides action buttons when no status handler is provided (section cards)', () => {
    render(<OpportunityCard opportunity={sample} onSelect={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Favorite' })).toBeNull();
  });
});
