import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseKraverzHtml } from '../src/kraverz-fetcher.js';

const fixture = readFileSync(join(__dirname, 'fixtures/kraverz.html'), 'utf-8');

// The fixtures were captured in February 2026. Upstream prints no year, so the
// parser infers it from today; pin today or these fail once it drifts.
const TODAY = '2026-02-20';

describe('Kraverz fetcher', () => {
  it('parses multiple days from fixture HTML', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    // 6 entries minus 1 CLOSED = 5
    expect(result.flavors.length).toBe(5);
  });

  it('extracts correct dates', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    const dates = result.flavors.map(f => f.date);
    expect(dates).toContain('2026-02-19');
    expect(dates).toContain('2026-02-21');
    expect(dates).toContain('2026-02-23');
  });

  it('title-cases ALL CAPS flavor names', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    const feb19 = result.flavors.find(f => f.date === '2026-02-19');
    expect(feb19.title).toBe('Caramel Fudge Brownie');
  });

  it('handles ampersand entities', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    const feb21 = result.flavors.find(f => f.date === '2026-02-21');
    expect(feb21.title).toContain('M&M');
  });

  it('excludes CLOSED days', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    const feb22 = result.flavors.find(f => f.date === '2026-02-22');
    expect(feb22).toBeUndefined();
  });

  it('returns brand name and address', () => {
    const result = parseKraverzHtml(fixture, TODAY);
    expect(result.name).toBe('Kraverz Frozen Custard');
    expect(result.address).toContain('Fond du Lac');
  });

  it('returns empty flavors for empty HTML', () => {
    const result = parseKraverzHtml('<html><body></body></html>');
    expect(result.flavors).toEqual([]);
  });
});

describe('Kraverz year inference', () => {
  const page = (...dates) => dates.map(d =>
    `<div class="Flavor"><div class="flavorDate">${d}</div><div class="flavorName">TURTLE</div></div>`).join('');
  const datesFor = (today, ...dates) => parseKraverzHtml(page(...dates), today).flavors.map(f => f.date);

  it('dates January entries in the next year when read in December', () => {
    expect(datesFor('2026-12-31', '12/31', '01/01', '01/30')).toEqual(['2026-12-31', '2027-01-01', '2027-01-30']);
  });

  it('keeps leftover December entries in the old year once January starts', () => {
    expect(datesFor('2027-01-01', '12/02', '12/31', '01/01')).toEqual(['2026-12-02', '2026-12-31', '2027-01-01']);
  });

  it('skips a day that does not exist', () => {
    expect(datesFor('2026-03-01', '02/29', '02/28')).toEqual(['2026-02-28']);
  });
});
