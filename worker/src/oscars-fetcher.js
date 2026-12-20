/**
 * Fetches and parses Oscar's Frozen Custard flavor data.
 *
 * Oscar's publishes a full month schedule (+ next month forecast) at
 * oscarscustard.com/index.php/flavors/ via a WordPress page.
 *
 * The page is JS-rendered (Divi theme) so we fetch via the WP REST API:
 *   /wp-json/wp/v2/pages?slug=flavors&_fields=content
 *
 * HTML structure: table.wpsm-comptable > tbody > tr > td (day) + td (flavor links)
 * Date format in cells: "Sun 1", "Mon 2", "Tue 3", etc.
 * Month determined from heading: "February FLAVORS", "March FLAVOR FORECAST"
 * Some days have "-or-" alternatives: "CHERRY CHIP -or- BUTTER ALMOND"
 */

import { centralDateString, resolveYear } from './date-util.js';
import { htmlToText } from './html-text.js';

const MONTH_NAMES = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

/**
 * Parse Oscar's flavor page HTML content (from WP REST API).
 * @param {string} html - The rendered content from the WordPress page
 * @param {string} [today] - Central date (YYYY-MM-DD); injectable for tests
 * @returns {{ name: string, address: string, flavors: Array<{date: string, title: string, description: string}> }}
 */
export function parseOscarsHtml(html, today = centralDateString()) {
  const flavors = [];
  const currentMonth = parseInt(today.slice(5, 7), 10);

  // Find all tables and their preceding month headings
  // Split content by table tags to process each table with its heading
  const sections = html.split(/<table[^>]*class="[^"]*wpsm-comptable[^"]*"[^>]*>/i);

  for (let i = 1; i < sections.length; i++) {
    // Look for month name in the content before this table (previous section's tail)
    const preceding = sections[i - 1];
    let month = null;

    // Match month names in headings like "February FLAVORS" or "March FLAVOR FORECAST"
    for (const [name, num] of Object.entries(MONTH_NAMES)) {
      // Some Oscar's headings use letter-spaced month text (e.g. "M A R C H"),
      // so allow optional whitespace between month letters.
      const spaced = name.split('').join('\\s*');
      const pattern = new RegExp(`\\b${spaced}\\b`, 'i');
      if (pattern.test(preceding.slice(-500))) { // Check last 500 chars before table
        month = num;
      }
    }

    if (!month) {
      // Fallback: use current month for first table, next month for second
      month = i === 1 ? currentMonth : (currentMonth % 12) + 1;
    }

    const tableContent = sections[i].split(/<\/table>/i)[0] || '';

    // Parse rows: td with "Day N" pattern + td with flavor links. Split into rows
    // before looking for cells, so stray markup in one row can't swallow the next.
    for (const row of tableContent.split(/<tr[^>]*>/i)) {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
      if (cells.length < 2) continue;

      const dateCell = cells[0].replace(/<[^>]+>/g, '').trim();
      const flavorCell = cells[1];

      // Parse "Day N" format (e.g., "Sun 1", "Mon 2", "Thur 12")
      const dateMatch = dateCell.match(/^(?:Sun|Mon|Tue|Wed|Thur?|Fri|Sat)\s+(\d{1,2})$/i);
      if (!dateMatch) continue;

      const date = resolveYear(month, parseInt(dateMatch[1], 10), today);
      if (!date) continue;

      // Extract flavor names from links and text, "-or-" separators included
      const flavorText = htmlToText(flavorCell);

      if (!flavorText) continue;

      // Title case the ALL CAPS name (include possessive 's to keep "OSCAR'S" → "Oscar's")
      const title = flavorText.replace(/\b[A-Z]{2,}(?:'[A-Z])?/g, w =>
        w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
      ).replace(/\bM&m\b/gi, 'M&M')
       .replace(/-or-/g, '-or-')
       .replace(/\bPb\b/g, 'PB');

      flavors.push({ date, title, description: '' });
    }
  }

  return {
    name: "Oscar's Frozen Custard",
    address: '3799 S Moorland Rd, New Berlin, WI',
    flavors,
  };
}

/**
 * Fetch flavor data for Oscar's via WordPress REST API.
 * @param {string} slug - "oscars" or "oscars-muskego"
 * @param {Function} [fetchFn] - Injectable fetch function for testing
 * @returns {Promise<{name: string, address: string, flavors: Array}>}
 */
export async function fetchOscarsFlavors(slug, fetchFn = globalThis.fetch) {
  const url = 'https://www.oscarscustard.com/wp-json/wp/v2/pages?slug=flavors&_fields=content';
  const response = await fetchFn(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CustardCalendar/1.0)',
      'Accept': 'application/json',
      'Referer': 'https://www.oscarscustard.com/',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Oscar's flavor page: ${response.status}`);
  }

  const pages = await response.json();
  if (!pages.length || !pages[0].content || !pages[0].content.rendered) {
    throw new Error("No flavor content found in Oscar's WordPress API response");
  }

  return parseOscarsHtml(pages[0].content.rendered);
}
