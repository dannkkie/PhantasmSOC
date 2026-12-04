import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/index';
import { mixedText } from './arbitraries';

/** Hidden ranges, written out independently of the implementation. */
function isHiddenCodePoint(cp: number): boolean {
  return (
    (cp >= 0xe0000 && cp <= 0xe007f) ||
    (cp >= 0x200b && cp <= 0x200d) ||
    cp === 0x2060 ||
    cp === 0xfeff ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  );
}

/**
 * Sequence of Visible_Characters as code points. Valid surrogate pairs form one
 * code point; any unpaired surrogate code unit is hidden and skipped.
 */
function visibleSequence(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const u = text.charCodeAt(i);
    if (u >= 0xd800 && u <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        const cp = 0x10000 + ((u - 0xd800) << 10) + (next - 0xdc00);
        i++;
        if (!isHiddenCodePoint(cp)) out.push(cp);
      }
      continue;
    }
    if (u >= 0xdc00 && u <= 0xdfff) continue;
    if (!isHiddenCodePoint(u)) out.push(u);
  }
  return out;
}

function checkVisiblePreserved(text: string): void {
  const { clean } = sanitize(text);
  expect(visibleSequence(clean)).toEqual(visibleSequence(text));
}

describe('Property 4: Sanitize preserves visible characters', () => {
  // **Validates: Requirements 6.1, 9.5**
  it('holds for mixed hidden characters, lone surrogates and homoglyphs', () => {
    fc.assert(
      fc.property(mixedText, (text) => {
        checkVisiblePreserved(text);
      }),
      { numRuns: 200 },
    );
  });

  it('holds for arbitrary UTF-16 code unit strings (including lone surrogates)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 60 }), (text) => {
        checkVisiblePreserved(text);
      }),
      { numRuns: 200 },
    );
  });
});
