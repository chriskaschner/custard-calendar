/**
 * Plain text from an HTML fragment, for flavor names and descriptions.
 *
 * Upstream CMSes mix named, decimal and zero-padded codes for the same
 * character (Kopp's emits both &amp; and &#038; for an ampersand), so listing
 * them one by one in each parser misses some and they reach calendar titles.
 */

const NAMED = {
  amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>',
  lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d',
  ndash: '\u2013', mdash: '\u2014', hellip: '\u2026',
  reg: '\u00ae', trade: '\u2122', ntilde: '\u00f1', eacute: '\u00e9',
};

function decodeEntity(whole, code) {
  if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? whole;
  const isHex = /^#x/i.test(code);
  const point = parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
  // String.fromCodePoint throws past the end of Unicode.
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
}

/**
 * @param {string} fragment
 * @returns {string} tags dropped, codes decoded once, quotes and dashes
 *   straightened, trademark signs removed, whitespace collapsed
 */
export function htmlToText(fragment) {
  return fragment
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00ae\u2122]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
