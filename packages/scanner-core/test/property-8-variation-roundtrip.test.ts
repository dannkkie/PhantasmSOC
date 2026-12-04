import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { scan } from '../src/index';
import { carrierText, nonEmptyPrintableAscii, encodeVariationRun } from './arbitraries';

/** Encode arbitrary bytes 0..255 as variation selectors (requirement 1.10 mapping). */
function encodeBytes(bytes: number[]): string {
  return bytes
    .map((b) => String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + (b - 16)))
    .join('');
}

const isPrintable = (b: number) => b >= 0x20 && b <= 0x7e;

describe('Property 8: Variation selector round trip', () => {
  // Validates: Requirements 1.1, 1.10
  it('Property 8: Variation selector round trip — printable ASCII decodes to the original string', () => {
    fc.assert(
      fc.property(carrierText, nonEmptyPrintableAscii, carrierText, (prefix, payload, suffix) => {
        const text = prefix + encodeVariationRun(payload) + suffix;
        const prefixLen = Array.from(prefix).length;
        const runLen = payload.length; // one code point per selector
        const findings = scan(text).filter((f) => f.type === 'variation');

        expect(findings).toHaveLength(1);
        const f = findings[0]!;
        expect(f.decoded).toBe(payload);
        expect(f.start).toBe(prefixLen);
        expect(f.end).toBe(prefixLen + runLen);
        expect(f.severity).toBe('warn');
      }),
      { numRuns: 200 },
    );
  });

  // Validates: Requirements 1.1, 1.10
  it('Property 8: Variation selector round trip — runs containing a non-printable byte have no decoded', () => {
    const bytesWithNonPrintable = fc
      .array(fc.integer({ min: 0, max: 255 }), { minLength: 1, maxLength: 40 })
      .filter((bs) => bs.some((b) => !isPrintable(b)));

    fc.assert(
      fc.property(carrierText, bytesWithNonPrintable, carrierText, (prefix, bytes, suffix) => {
        const text = prefix + encodeBytes(bytes) + suffix;
        const findings = scan(text).filter((f) => f.type === 'variation');

        expect(findings).toHaveLength(1);
        expect(findings[0]!.decoded).toBeUndefined();
      }),
      { numRuns: 200 },
    );
  });
});
