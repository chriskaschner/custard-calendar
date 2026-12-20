import { describe, it, expect } from 'vitest';
import { htmlToText } from '../src/html-text.js';

describe('htmlToText', () => {
  it('decodes decimal, zero-padded and hex codes', () => {
    expect(htmlToText('A &#38; B &#038; C &#x26; D')).toBe('A & B & C & D');
  });

  it('decodes once, so escaped text is not decoded a second time', () => {
    expect(htmlToText('&amp;#038;')).toBe('&#038;');
  });

  it('straightens quotes and dashes, however they were written', () => {
    expect(htmlToText('&#8216;N \u2019n &rsquo;n &ldquo;x&rdquo; a \u2013 b')).toBe('\'N \'n \'n "x" a - b');
  });

  it('drops tags and collapses whitespace, including non-breaking spaces', () => {
    expect(htmlToText(' <b>Red</b>&nbsp; \n Raspberry ')).toBe('Red Raspberry');
  });

  it('leaves unknown names and impossible codes alone instead of throwing', () => {
    expect(htmlToText('&madeup; &#99999999; &#0;')).toBe('&madeup; &#99999999; &#0;');
  });
});
