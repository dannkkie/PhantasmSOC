import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scan } from '../src/index';
import { asciiString, carrierText, embed, encodeTagRun } from './arbitraries';

describe('scan tag runs', () => {
  // Feature: scanner, Property 1: Tag run round trip
  // Validates: Requirements 1.1, 1.2
  // Validates: Requirements 9.2
  it('Property 1: Tag run round trip', () => {
    fc.assert(
      fc.property(asciiString, carrierText, carrierText, (payload, prefix, suffix) => {
        const text = embed(prefix, encodeTagRun(payload), suffix);
        const findings = scan(text).filter((f) => f.type === 'tag');
        expect(findings.length).toBe(1);
        expect(findings[0]!.decoded).toBe(payload);
      }),
      { numRuns: 200 },
    );
  });
});
