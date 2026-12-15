import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';

afterEach(cleanup);

describe('App smoke test', () => {
  it('renders the Money OS shell', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Money OS' })).toBeTruthy();
    expect(screen.getByText(/Sprint 0 scaffold/)).toBeTruthy();
  });

  it('shows bridge-missing fallback outside Electron', () => {
    render(<App />);
    expect(screen.getByText(/Database bridge unavailable/)).toBeTruthy();
  });
});
