import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src';

// Validates: Requirements 1.5, 9.8

const HIGH = '\uD83D';
const LOW = '\uDE00';
const ZWSP = '\u200B';

const isHigh = (u: number) => u >= 0xd800 && u <= 0xdbff;
const isLow = (u: number) => u >= 0xdc00 && u <= 0xdfff;

/** True when the string contains any surrogate code unit (lone or paired). */
function hasAnySurrogateUnit(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i);
    if (isHigh(u) || isLow(u)) return true;
  }
  return false;
}

const shape = (text: string) =>
  scan(text).map(({ type, start, end }) => ({ type, start, end }));

describe('lone and interleaved surrogates (criteria 1.1, 1.5)', () => {
  it('reports a lone high surrogate as a surrogate finding', () => {
    const text = `a${HIGH}b`;
    expect(shape(text)).toEqual([{ type: 'surrogate', start: 1, end: 2 }]);
    expect(scan(text)[0]).toMatchObject({ severity: 'warn' });
  });

  it('reports a lone high surrogate at the end of input', () => {
    expect(shape(`a${HIGH}`)).toEqual([{ type: 'surrogate', start: 1, end: 2 }]);
  });

  it('reports a lone low surrogate as a surrogate finding', () => {
    const text = `a${LOW}b`;
    expect(shape(text)).toEqual([{ type: 'surrogate', start: 1, end: 2 }]);
    expect(scan(text)[0]).toMatchObject({ severity: 'warn' });
  });

  it('reports a lone low surrogate at the start of input', () => {
    expect(shape(`${LOW}a`)).toEqual([{ type: 'surrogate', start: 0, end: 1 }]);
  });

  it('does not report a valid surrogate pair', () => {
    expect(scan('a\u{1F600}b')).toEqual([]);
  });

  it('reports a hidden character between a high and a low surrogate, and both surrogates', () => {
    const text = `${HIGH}${ZWSP}${LOW}`;
    expect(shape(text)).toEqual([
      { type: 'surrogate', start: 0, end: 1 },
      { type: 'zero-width', start: 1, end: 2 },
      { type: 'surrogate', start: 2, end: 3 },
    ]);
    const surrogates = scan(text).filter((f) => f.type === 'surrogate');
    expect(surrogates).toHaveLength(2);
    expect(surrogates.every((f) => f.severity === 'warn')).toBe(true);
  });

  it('treats a high surrogate followed by another high surrogate as lone, keeping a following valid pair', () => {
    const text = `${HIGH}${HIGH}${LOW}`; // lone high, then a valid pair
    expect(shape(text)).toEqual([{ type: 'surrogate', start: 0, end: 1 }]);
  });
});

describe('sanitize does not reassemble surrogate pairs (criterion 1.5)', () => {
  it('removes a lone high surrogate', () => {
    const { clean, removed } = sanitize(`a${HIGH}b`);
    expect(clean).toBe('ab');
    expect(removed.map((f) => f.type)).toEqual(['surrogate']);
  });

  it('removes a lone low surrogate', () => {
    const { clean, removed } = sanitize(`a${LOW}b`);
    expect(clean).toBe('ab');
    expect(removed.map((f) => f.type)).toEqual(['surrogate']);
  });

  it('does not form a valid pair when a hidden character separated a high and a low surrogate', () => {
    const text = `x${HIGH}${ZWSP}${LOW}y`;
    // Sanity: naive removal of only the hidden character would create a valid pair.
    const naive = text.replace(ZWSP, '');
    expect(naive).toBe(`x${HIGH}${LOW}y`);
    expect(naive).toContain('\u{1F600}');

    const { clean, removed } = sanitize(text);
    expect(clean).toBe('xy');
    expect(clean).not.toContain('\u{1F600}');
    expect(hasAnySurrogateUnit(clean)).toBe(false);
    expect(removed.map((f) => f.type)).toEqual(['surrogate', 'zero-width', 'surrogate']);
  });

  it('yields an empty clean string for the bare high / hidden / low input', () => {
    const { clean } = sanitize(`${HIGH}${ZWSP}${LOW}`);
    expect(clean).toBe('');
  });

  it('leaves no hidden findings when rescanning clean', () => {
    const inputs = [
      `${HIGH}${ZWSP}${LOW}`,
      `a${HIGH}${ZWSP}${LOW}b`,
      `${HIGH}${LOW}${LOW}`,
      `${LOW}${HIGH}`,
      `${HIGH}\u2060${ZWSP}${LOW}`,
      `${HIGH}\u202E${LOW}z`,
      `${HIGH}${String.fromCodePoint(0xe0041)}${LOW}`,
    ];
    for (const input of inputs) {
      const { clean } = sanitize(input);
      expect(scan(clean).filter((f) => f.type !== 'homoglyph')).toEqual([]);
      expect(sanitize(clean).clean).toBe(clean);
    }
  });

  it('keeps a pre-existing valid pair intact while removing surrounding lone surrogates', () => {
    const text = `${HIGH}\u{1F600}${LOW}`;
    const { clean } = sanitize(text);
    expect(clean).toBe('\u{1F600}');
    expect(scan(clean)).toEqual([]);
  });

  it('does not create a pair from a hidden character between a valid pair and neighbours', () => {
    const text = `${HIGH}${ZWSP}\u{1F600}${ZWSP}${LOW}`;
    const { clean } = sanitize(text);
    expect(clean).toBe('\u{1F600}');
  });
});
