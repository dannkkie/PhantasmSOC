import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scan } from '../src/index';
import { carrierText, nonEmptyPrintableAscii, printableAscii } from './arbitraries';

describe('Property 2: No false positives', () => {
  // **Validates: Requirements 1.1, 1.13, 9.3**
  it('Property 2: No false positives - carrier text yields zero findings', () => {
    fc.assert(
      fc.property(carrierText, (text) => {
        expect(scan(text)).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });

  // **Validates: Requirements 1.1, 1.13, 9.3**
  it('Property 2: No false positives - printable ASCII (incl. empty) yields zero findings', () => {
    fc.assert(
      fc.property(printableAscii, (text) => {
        expect(scan(text)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  // **Validates: Requirements 1.1, 1.13, 9.3**
  it('Property 2: No false positives - non-empty printable ASCII yields zero findings', () => {
    fc.assert(
      fc.property(nonEmptyPrintableAscii, (text) => {
        expect(scan(text)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
