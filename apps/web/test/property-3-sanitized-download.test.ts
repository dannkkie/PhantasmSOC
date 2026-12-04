import { scan, sanitize } from '@phantasmsoc/scanner-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { downloadPayload } from '../src/download';
import { runExorcism } from '../src/state';

// Property 3: Sanitized download has zero hidden-character findings.
// Validates: Requirements 5.2, 5.4, 5.5, 5.9
const HIDDEN = new Set(['tag', 'zero-width', 'bidi', 'variation', 'surrogate']);
const codeUnits = fc.array(fc.integer({ min: 0, max: 0xffff }), { maxLength: 40 }).map((u) => String.fromCharCode(...u));
const text = fc.oneof(codeUnits, fc.fullUnicodeString({ maxLength: 40 }), fc.tuple(codeUnits, fc.fullUnicodeString()).map(([a, b]) => a + b));
const fileName = fc
  .tuple(fc.stringMatching(/^[a-z0-9-]{1,12}$/), fc.constantFrom('.md', '.txt', '.json', '.html'))
  .map(([stem, ext]) => stem + ext);

describe('Property 3: sanitized download', () => {
  it('saves sanitize().clean under the original name with zero hidden-character findings', () => {
    fc.assert(
      fc.property(text, fileName, (t, name) => {
        const payload = downloadPayload(runExorcism(t).clean, name);
        expect(payload.text).toBe(sanitize(t).clean);
        expect(payload.fileName).toBe(name);
        expect(scan(payload.text).filter((f) => HIDDEN.has(f.type))).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });
});