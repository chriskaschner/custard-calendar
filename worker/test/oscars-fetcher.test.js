import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseOscarsHtml } from '../src/oscars-fetcher.js';

const fixture = readFileSync(join(__dirname, 'fixtures/oscars-flavors.html'), 'utf-8');

// The fixtures were captured in February 2026. Upstream prints no year, so the
// parser infers it from today; pin today or these fail once it drifts.
const TODAY = '2026-02-20';

describe('Oscar\'s fetcher', () => {
  it('parses full month from February table', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const febFlavors = result.flavors.filter(f => f.date.startsWith('2026-02'));
    expect(febFlavors.length).toBe(28);
  });

  it('parses March forecast table', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const marFlavors = result.flavors.filter(f => f.date.startsWith('2026-03'));
    expect(marFlavors.length).toBe(7);
  });

  it('extracts correct dates', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const dates = result.flavors.map(f => f.date);
    expect(dates).toContain('2026-02-01');
    expect(dates).toContain('2026-02-14');
    expect(dates).toContain('2026-02-28');
    expect(dates).toContain('2026-03-01');
  });

  it('title-cases ALL CAPS flavor names', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const feb1 = result.flavors.find(f => f.date === '2026-02-01');
    expect(feb1.title).toBe('Badger Claw');
  });

  it('preserves -or- alternatives', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const feb3 = result.flavors.find(f => f.date === '2026-02-03');
    expect(feb3.title).toContain('-or-');
    expect(feb3.title).toContain('Cherry Chip');
    expect(feb3.title).toContain('Butter Almond');
  });

  it('handles HTML entities (apostrophe)', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const feb17 = result.flavors.find(f => f.date === '2026-02-17');
    expect(feb17.title).toContain("Oscar's");
  });

  it('handles ampersand entities', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const feb20 = result.flavors.find(f => f.date === '2026-02-20');
    expect(feb20.title).toContain('M&M');
  });

  it('returns brand name and address', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    expect(result.name).toBe("Oscar's Frozen Custard");
    expect(result.address).toContain('New Berlin');
  });

  it('returns empty flavors for empty HTML', () => {
    const result = parseOscarsHtml('<html><body></body></html>');
    expect(result.flavors).toEqual([]);
  });

  it('handles March forecast entries (mixed case, no bold links)', () => {
    const result = parseOscarsHtml(fixture, TODAY);
    const mar4 = result.flavors.find(f => f.date === '2026-03-04');
    expect(mar4).toBeDefined();
    expect(mar4.title).toContain('Strawberry Cheesecake');
  });

  it('parses March forecast table when current month is March', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-03-10T12:00:00Z'));
      const result = parseOscarsHtml(fixture);
      const marFlavors = result.flavors.filter(f => f.date.startsWith('2026-03'));
      expect(marFlavors.length).toBe(7);
      expect(marFlavors.map(f => f.date)).toContain('2026-03-01');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Oscar's year inference", () => {
  const table = (heading, ...days) => `<h2>${heading}</h2><table class="wpsm-comptable"><tbody>${
    days.map(d => `<tr><td>Thu ${d}</td><td>TURTLE</td></tr>`).join('')}</tbody></table>`;
  const datesFor = (today, html) => parseOscarsHtml(html, today).flavors.map(f => f.date);

  it('dates the January forecast in the next year when read in December', () => {
    const html = table('December FLAVORS', 31) + table('January FLAVOR FORECAST', 1);
    expect(datesFor('2026-12-31', html)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('keeps a leftover December table in the old year once January starts', () => {
    const html = table('December FLAVORS', 1, 31) + table('January FLAVOR FORECAST', 1);
    expect(datesFor('2027-01-01', html)).toEqual(['2026-12-01', '2026-12-31', '2027-01-01']);
  });

  it('reads tables without a month heading as this month, then next month', () => {
    const html = table('Flavors', 31) + table('Forecast', 1);
    expect(datesFor('2026-12-31', html)).toEqual(['2026-12-31', '2027-01-01']);
  });
});

describe("Oscar's broken row markup", () => {
  it('keeps a day with stray markup between its cells, and the day after it', () => {
    // Copied from the live page on 2026-12-20: the "<p><" lost both days.
    const html = `<h2>DECEMBER FLAVORS</h2><table class="wpsm-comptable"><tbody>
<tr>
<td>Sat 26</td>
<p><

<td><strong><a id="overlay_unique_id_205700" href="#open-overlay">HEATH BAR</a></strong></td>
</tr>
<tr>
<td>Sun 27</td>
<td><strong><a id="overlay_unique_id_205141" href="#open-overlay"><b>CHOCOLATE COVERED CHERRY</b></a></strong></td>
</tr>
</tbody></table>`;
    expect(parseOscarsHtml(html, '2026-12-20').flavors.map(f => [f.date, f.title])).toEqual([
      ['2026-12-26', 'Heath Bar'],
      ['2026-12-27', 'Chocolate Covered Cherry'],
    ]);
  });
});
