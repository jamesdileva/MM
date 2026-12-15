import { describe, expect, it } from 'vitest';
import { parseNewsroomList } from './newsList';

const FIXTURE_HTML = `
<html><body><main>
<ul>
  <li><a href="/newsroom/working-families-tax-cuts">Working Families Tax Cuts</a></li>
  <li><a href="/newsroom">Newsroom home</a></li>
  <li>
    <a href="/newsroom/irs-reminder-get-ready-now-for-2027-filing-season">IRS reminder: Get Ready now for 2027 filing season</a>
    <span>Dec 7, 2026 — The IRS today urged taxpayers to get ready.</span>
  </li>
  <li>
    <a href="/newsroom/irs-announces-new-resources-for-the-federal-scholarship-tax-credit">IRS announces new resources for the Federal Scholarship Tax Credit</a>
    <span>Dec 2, 2026 — Details inside.</span>
  </li>
  <li>
    <a href="/newsroom/irs-reminder-get-ready-now-for-2027-filing-season">IRS reminder: Get Ready now for 2027 filing season</a>
  </li>
  <li><a href="https://example.com/newsroom/irs-reminder-get-ready-now-for-2027-filing-season">Off-site mirror headline that is long enough to matter</a></li>
</ul>
</main></body></html>`;

describe('parseNewsroomList', () => {
  it('extracts release anchors, excludes nav/index/duplicate/off-origin links', () => {
    const items = parseNewsroomList(FIXTURE_HTML, 'https://www.irs.gov/newsroom');
    expect(items).toHaveLength(2);
    expect(items[0].title).toContain('Get Ready now for 2027 filing season');
    expect(items[0].url).toBe(
      'https://www.irs.gov/newsroom/irs-reminder-get-ready-now-for-2027-filing-season',
    );
    expect(items[0].category).toBe('Tax');
    expect(items[1].title).toContain('Federal Scholarship Tax Credit');
  });

  it('respects the limit', () => {
    const items = parseNewsroomList(FIXTURE_HTML, 'https://www.irs.gov/newsroom', { limit: 1 });
    expect(items).toHaveLength(1);
  });
});
