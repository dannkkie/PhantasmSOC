import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src/index';
import { mixedText } from './arbitraries';

// Property 6: Sanitize's removed list matches scan exactly
describe("Property 6: Sanitize's removed list matches scan exactly", () => {
  // **Validates: Requirements 6.3, 6.4**
  it('sanitize(t).removed deep-equals scan(t) and homoglyph words remain in clean', () => {
    fc.assert(
      fc.property(mixedText, (text) => {
        const { clean, removed } = sanitize(text);
        const findings = scan(text);
        expect(removed).toEqual(findings);

        // Offsets are relative to the original text: homoglyph spans, read from
        // the original by code point offset, must survive unchanged in clean.
        const cps = Array.from(text);
        for (const f of findings) {
          if (f.type !== 'homoglyph') continue;
          const word = cps.slice(f.start, f.end).join('');
          expect(clean.includes(word)).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('holds for arbitrary UTF-16 code unit strings (including lone surrogates)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 60 }), (text) => {
        expect(sanitize(text).removed).toEqual(scan(text));
      }),
      { numRuns: 200 },
    );
  });
});
