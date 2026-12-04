import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src/index';
import { carrierText, homoglyphWord, wordSeparator } from './arbitraries';

const cpLength = (s: string): number => Array.from(s).length;

describe('homoglyph words', () => {
  // Feature: scanner, Property 7: Homoglyph round trip
  // Validates: Requirements 1.3, 6.3
  it('Property 7: Homoglyph round trip', () => {
    fc.assert(
      fc.property(
        homoglyphWord,
        carrierText,
        carrierText,
        wordSeparator,
        wordSeparator,
        (word, prefix, suffix, sepBefore, sepAfter) => {
          const before = prefix + sepBefore;
          const text = before + word.substituted + sepAfter + suffix;

          const homoglyphs = scan(text).filter((f) => f.type === 'homoglyph');
          expect(homoglyphs.length).toBe(1);
          const finding = homoglyphs[0]!;
          expect(finding.decoded).toBe(word.original);
          expect(finding.start).toBe(cpLength(before));
          expect(finding.end).toBe(cpLength(before) + cpLength(word.substituted));

          const { clean, removed } = sanitize(text);
          expect(clean).toBe(text);
          expect(clean).toContain(word.substituted);
          expect(removed).toContainEqual(finding);
        },
      ),
      { numRuns: 200 },
    );
  });
});
