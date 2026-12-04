import { scan, type Finding } from '@phantasmsoc/scanner-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { findingsNearPointer, layoutCodePoints, LENS_RADIUS_PX } from '../src/lens';
import { revealText } from '../src/reveal';

// Property 1: Lens reveal matches findings.
// Validates: Requirements 2.2, 2.4, 2.9, 2.10
const METRICS = { charWidth: 9, lineHeight: 18 };

const visible = fc.stringOf(fc.constantFrom(...'abc xyz.,\n'.split('')), { maxLength: 30 });
const tagRun = fc
  .stringOf(fc.constantFrom(...'BOO say hi'.split('')), { minLength: 1, maxLength: 12 })
  .map((s) => Array.from(s, (c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join(''));
const hidden = fc.oneof(
  tagRun,
  fc.constantFrom('\u200b', '\u200d\u200c', '\u2060', '\ufeff', '\u202e', '\u2066', '\ufe0f'),
);
const documentText = fc
  .array(fc.tuple(visible, fc.option(hidden, { nil: undefined })), { maxLength: 8 })
  .map((parts) => parts.map(([v, h]) => v + (h ?? '')).join(''));
const pointer = fc.record({ x: fc.integer({ min: -50, max: 600 }), y: fc.integer({ min: -50, max: 400 }) });

/** Independent oracle: row and column of a code point offset, counted from newlines. */
function cell(text: string, offset: number): { x: number; y: number } {
  const before = Array.from(text).slice(0, offset);
  const lastNl = before.lastIndexOf('\n');
  const row = before.filter((c) => c === '\n').length;
  return { x: (offset - lastNl - 1) * METRICS.charWidth, y: row * METRICS.lineHeight };
}

describe('Property 1: lens reveal matches findings', () => {
  it('reveals exactly the Findings within the lens radius, with decoded or fallback text', () => {
    fc.assert(
      fc.property(documentText, pointer, (text, p) => {
        const findings = scan(text);
        const revealed = findingsNearPointer(layoutCodePoints(text, METRICS), findings, p, LENS_RADIUS_PX);
        const expected = findings.filter((f) => {
          const c = cell(text, f.start);
          return (c.x - p.x) ** 2 + (c.y - p.y) ** 2 <= LENS_RADIUS_PX ** 2;
        });
        expect(revealed).toEqual(expected);
        for (const f of revealed) {
          expect(findings).toContain(f);
          const shown = revealText(text, f);
          if (f.decoded !== undefined) {
            expect(shown).toBe(f.decoded);
          } else {
            const codes = Array.from(text)
              .slice(f.start, f.end)
              .map((ch) => 'U+' + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'));
            expect(shown).toBe([f.type, ...codes].join(' '));
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it('reveals nothing when the Document has no Findings', () => {
    fc.assert(
      fc.property(visible, pointer, (text, p) => {
        const findings: Finding[] = scan(text);
        expect(findings).toEqual([]);
        expect(findingsNearPointer(layoutCodePoints(text, METRICS), findings, p)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});