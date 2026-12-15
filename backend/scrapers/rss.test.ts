import { describe, expect, it } from 'vitest';
import { parseRssFeed } from './rss';

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>CFPB Newsroom</title><link>https://www.consumerfinance.gov/about-us/newsroom/</link>
<item>
  <title>CFPB Announces Example Rule</title>
  <link>https://www.consumerfinance.gov/about-us/newsroom/example-rule/</link>
  <description>&lt;p&gt;Today the CFPB announced &lt;b&gt;something&lt;/b&gt; important.&lt;/p&gt;</description>
  <pubDate>Thu, 10 Dec 2026 00:00:00 -0500</pubDate>
</item>
<item><title></title><link>https://example.com/no-title</link></item>
</channel></rss>`;

const ATOM_FIXTURE = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<entry>
  <title>Atom headline here</title>
  <link href="https://example.com/atom-story"/>
  <summary>An atom summary with enough text.</summary>
  <published>2026-12-10T00:00:00Z</published>
</entry>
</feed>`;

describe('parseRssFeed', () => {
  it('parses RSS items, strips markup, applies config, skips title-less items', () => {
    const items = parseRssFeed(RSS_FIXTURE, {
      category: 'Government',
      tags: ['cfpb'],
    });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('CFPB Announces Example Rule');
    expect(items[0].description).toContain('Today the CFPB announced something important.');
    expect(items[0].category).toBe('Government');
    expect(items[0].url).toBe('https://www.consumerfinance.gov/about-us/newsroom/example-rule/');
    expect(items[0].expiration).toBeUndefined();
  });

  it('parses Atom entries with href links', () => {
    const items = parseRssFeed(ATOM_FIXTURE);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Atom headline here');
    expect(items[0].url).toBe('https://example.com/atom-story');
  });
});
