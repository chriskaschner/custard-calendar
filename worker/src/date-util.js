/**
 * Central-time date helpers.
 *
 * Every brand this platform tracks operates in America/Chicago, so "today" must
 * mean today in Central, not today in UTC. Deriving it from UTC files evening
 * flavors under the next day: between 7pm Central and midnight (5h/day CDT, 6h
 * CST) the UTC date has already rolled over. That mis-stamped date reaches both
 * the API response and the append-only D1 snapshot record, so it corrupts
 * history as well as the display.
 */

const CENTRAL_TZ = 'America/Chicago';

const CENTRAL_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: CENTRAL_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Current date in America/Chicago as YYYY-MM-DD.
 *
 * Assembled from formatToParts rather than a formatted locale string so the
 * output shape cannot shift with ICU locale formatting.
 *
 * @param {Date} [now] - Instant to convert; defaults to now.
 * @returns {string} ISO date (YYYY-MM-DD) in Central time
 */
export function centralDateString(now = new Date()) {
  const parts = CENTRAL_DATE_FORMAT.formatToParts(now);
  const get = (type) => parts.find(p => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Central date for a timestamp that may be missing or malformed.
 *
 * Intl throws on an Invalid Date, so anything unparseable has to be caught here
 * rather than at each call site.
 *
 * @param {string|Date|null|undefined} value
 * @returns {string|null} ISO date in Central, or null if unusable
 */
export function centralDateStringOrNull(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return centralDateString(date);
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Attach a year to a bare month and day, choosing whichever candidate year puts
 * the date closest to today. No brand prints a year, so on Jan 1 a leftover
 * "December 31" has to resolve backwards: dating it forwards writes rows a year
 * ahead into D1, where they linger.
 *
 * @param {number} month - 1-12
 * @param {number} day
 * @param {string} today - ISO date in Central
 * @returns {string|null} ISO date, or null if the day does not exist
 */
export function resolveYear(month, day, today) {
  if (!(month >= 1 && month <= 12)) return null;
  const todayYear = parseInt(today.slice(0, 4), 10);
  const todayMs = Date.parse(`${today}T00:00:00Z`);

  let best = null;
  for (const year of [todayYear - 1, todayYear, todayYear + 1]) {
    if (day < 1 || day > daysInMonth(year, month)) continue;
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const distance = Math.abs(Date.parse(`${iso}T00:00:00Z`) - todayMs);
    if (!best || distance < best.distance) best = { iso, distance };
  }
  return best ? best.iso : null;
}
