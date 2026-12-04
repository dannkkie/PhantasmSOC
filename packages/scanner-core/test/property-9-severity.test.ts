import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { scan } from '../src/index';
import { carrierText, mixedText } from './arbitraries';

// Property 9: Severity mapping is deterministic
// Validates: Requirements 1.8, 1.9

/** Independent code point decode of raw UTF-16; lone surrogates count as one code point each. */
function codePointsOf(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const u = text.charCodeAt(i);
    if (u >= 0xd800 && u <= 0xdbff && i + 1 < text.length) {
      const n = text.charCodeAt(i + 1);
      if (n >= 0xdc00 && n <= 0xdfff) {
        out.push(0x10000 + ((u - 0xd800) << 10) + (n - 0xdc00));
        i++;
        continue;
      }
    }
    out.push(u);
  }
  return out;
}

type Sev = 'info' | 'warn' | 'critical';

function expectedSeverity(type: string, start: number, end: number, cps: number[]): Sev {
  switch (type) {
    case 'tag':
    case 'bidi':
      return 'critical';
    case 'variation':
    case 'homoglyph':
    case 'surrogate':
      return 'warn';
    case 'zero-width':
      return end - start === 1 && start === 0 && cps[0] === 0xfeff ? 'info' : 'warn';
    default:
      throw new Error(`unexpected finding type ${type}`);
  }
}

describe('Property 9: Severity mapping is deterministic', () => {
  it('Property 9: Severity mapping is deterministic (Validates: Requirements 1.8, 1.9)', () => {
    fc.assert(
      fc.property(mixedText, (text) => {
        const cps = codePointsOf(text);
        for (const f of scan(text)) {
          expect(f.severity).toBe(expectedSeverity(f.type, f.start, f.end, cps));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('Property 9: a leading single U+FEFF is info, whatever follows (Validates: Requirements 1.9)', () => {
    fc.assert(
      fc.property(carrierText, (rest) => {
        // Carrier text never contains hidden characters, so the FEFF run is exactly one code point.
        const findings = scan('\ufeff' + rest);
        const first = findings.find((f) => f.type === 'zero-width');
        expect(first).toBeDefined();
        expect(first!.start).toBe(0);
        expect(first!.end).toBe(1);
        expect(first!.severity).toBe('info');
      }),
      { numRuns: 100 },
    );
  });

  it('Property 9: FEFF not alone or not at offset 0 is warn (Validates: Requirements 1.9)', () => {
    fc.assert(
      fc.property(carrierText.filter((s) => s.length > 0), (carrier) => {
        const notFirst = scan(carrier + '\ufeff').find((f) => f.type === 'zero-width');
        expect(notFirst!.severity).toBe('warn');
        const longerRun = scan('\ufeff\u200b' + carrier).find((f) => f.type === 'zero-width');
        expect(longerRun!.start).toBe(0);
        expect(longerRun!.end).toBe(2);
        expect(longerRun!.severity).toBe('warn');
      }),
      { numRuns: 100 },
    );
  });
});
