import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseKoppsHtml } from '../src/kopp-fetcher.js';

const fixture = readFileSync(join(__dirname, 'fixtures/kopps-flavor-preview.html'), 'utf-8');

// The fixtures were captured in February 2026. Upstream prints no year, so the
// parser infers it from today; pin today or these fail once it drifts.
const TODAY = '2026-02-20';

describe('Kopp\'s fetcher', () => {
  it('parses multiple flavors from fixture HTML', () => {
    const result = parseKoppsHtml(fixture, TODAY);
    // 2 flavors per day, at least 3 days = at least 6 entries
    expect(result.flavors.length).toBeGreaterThanOrEqual(6);
  });

  it('extracts correct dates', () => {
    const result = parseKoppsHtml(fixture, TODAY);
    const dates = result.flavors.map(f => f.date);
    // Fixture has 2/21, 2/22, 2/23
    expect(dates).toContain('2026-02-21');
    expect(dates).toContain('2026-02-22');
    expect(dates).toContain('2026-02-23');
  });

  it('returns separate entries for each flavor per day', () => {
    const result = parseKoppsHtml(fixture, TODAY);
    const feb21 = result.flavors.filter(f => f.date === '2026-02-21');
    expect(feb21.length).toBe(2);
    expect(feb21[0].title).toContain("Reese's Peanut Butter Kupps");
    expect(feb21[1].title).toContain('Heath Bar');
  });

  it('cleans HTML entities from flavor names', () => {
    const result = parseKoppsHtml(fixture, TODAY);
    const feb21 = result.flavors.find(f => f.date === '2026-02-21');
    // Should have apostrophe, not &rsquo;
    expect(feb21.title).toContain("Reese's");
    // Should not have (R) trademark
    expect(feb21.title).not.toContain('(R)');
  });

  it('returns brand name', () => {
    const result = parseKoppsHtml(fixture, TODAY);
    expect(result.name).toBe("Kopp's Frozen Custard");
  });

  it('returns empty flavors for empty HTML', () => {
    const result = parseKoppsHtml('<html><body></body></html>');
    expect(result.flavors).toEqual([]);
  });
});

const day = (id, heading, name = 'Turtle', desc = '') =>
  `<div id="${id}"><h2>${heading}</h2><div class="flavor-card"><h3>${name}</h3><p>${desc}</p></div></div>`;

describe("Kopp's year inference", () => {
  const datesFor = (today, html) => parseKoppsHtml(html, today).flavors.map(f => f.date);

  it('dates January days in the next year when read in December', () => {
    const html = day(1, 'Today&rsquo;s Flavors &#8211; Thursday 12/31') + day(2, 'Tomorrow &#8211; Friday 1/1');
    expect(datesFor('2026-12-31', html)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('keeps a leftover December day in the old year once January starts', () => {
    const html = day(1, 'Thursday 12/31') + day(2, 'Friday 1/1');
    expect(datesFor('2027-01-01', html)).toEqual(['2026-12-31', '2027-01-01']);
  });
});

describe("Kopp's names and descriptions", () => {
  it('decodes the character codes WordPress emits', () => {
    const [flavor] = parseKoppsHtml(
      day(1, 'Saturday 12/19', ' Kahlua &#038; Cream', 'Kahlua&reg; custard &#8211; it&#039;s &#8220;rich&#8221;'),
      '2026-12-19').flavors;
    expect(flavor.title).toBe('Kahlua & Cream');
    expect(flavor.description).toBe('Kahlua custard - it\'s "rich"');
  });
});
