import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scan } from '../src/index';
import { carrierText, mixedText } from './arbitraries';

/** Code point length where lone surrogates count as one code point each. */
function codePointLength(text: string): number {
  return Array.from(text).length;
}

function checkOrderedBoundedNonOverlapping(text: string): void {
  const findings = scan(text);
  const length = codePointLength(text);
  let prevEnd = 0;
  for (let i = 0; i < findings.length; i++) {
    const f = findings[i]!;
    expect(f.start).toBeGreaterThanOrEqual(0);
    expect(f.start).toBeLessThan(f.end);
    expect(f.end).toBeLessThanOrEqual(length);
    if (i > 0) {
      // sorted ascending by start, and no overlap with the previous span
      expect(f.start).toBeGreaterThanOrEqual(findings[i - 1]!.start);
      expect(f.start).toBeGreaterThanOrEqual(prevEnd);
    }
    prevEnd = f.end;
  }
}

describe('Property 5: Findings are ordered, bounded and non-overlapping', () => {
  // **Validates: Requirements 1.6, 1.11, 9.6**
  it('holds for mixed hidden characters, lone surrogates and homoglyphs', () => {
    fc.assert(
      fc.property(mixedText, (text) => {
        checkOrderedBoundedNonOverlapping(text);
      }),
      { numRuns: 200 },
    );
  });

  it('holds for arbitrary UTF-16 code unit strings (including lone surrogates)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 60 }), (text) => {
        checkOrderedBoundedNonOverlapping(text);
      }),
      { numRuns: 200 },
    );
  });

  it('holds for carrier text with no findings', () => {
    fc.assert(
      fc.property(carrierText, (text) => {
        checkOrderedBoundedNonOverlapping(text);
      }),
      { numRuns: 100 },
    );
  });
});
