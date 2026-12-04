import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src/index';
import { mixedText } from './arbitraries';

const HIDDEN_TYPES = new Set(['tag', 'zero-width', 'bidi', 'variation', 'surrogate']);

function checkSanitizeProperty(text: string): void {
  const { clean } = sanitize(text);
  const hidden = scan(clean).filter((f) => HIDDEN_TYPES.has(f.type));
  expect(hidden).toEqual([]);
  expect(sanitize(clean).clean).toBe(clean);
}

describe('Property 3: Sanitize removes all hidden findings and is idempotent', () => {
  // **Validates: Requirements 1.5, 6.1, 6.2, 9.4**
  it('holds for mixed hidden characters, lone surrogates and homoglyphs', () => {
    fc.assert(
      fc.property(mixedText, (text) => {
        checkSanitizeProperty(text);
      }),
      { numRuns: 300 },
    );
  });

  it('holds for arbitrary UTF-16 code unit strings (lone and interleaved surrogates)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 60 }), (text) => {
        checkSanitizeProperty(text);
      }),
      { numRuns: 300 },
    );
  });
});
