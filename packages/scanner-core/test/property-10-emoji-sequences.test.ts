import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src/index';

// Property 10: Emoji sequences are not hidden characters.
// U+200D (ZWJ) and U+FE0F (emoji presentation selector) are part of ordinary
// emoji. Inside real emoji sequences they must not be reported or removed;
// anywhere else they are still hidden characters.

const cp = (...points: number[]): string => String.fromCodePoint(...points);

/** Common ZWJ sequences (some with skin-tone modifiers or U+FE0F). */
const ZWJ_SEQUENCES: readonly string[] = [
  cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466), // family
  cp(0x1f469, 0x200d, 0x1f4bb), // woman technologist
  cp(0x1f9d1, 0x1f3fd, 0x200d, 0x1f4bb), // technologist, medium skin tone
  cp(0x1f3f3, 0xfe0f, 0x200d, 0x1f308), // rainbow flag
  cp(0x1f3f4, 0x200d, 0x2620, 0xfe0f), // pirate flag
  cp(0x2764, 0xfe0f, 0x200d, 0x1f525), // heart on fire
  cp(0x1f441, 0xfe0f, 0x200d, 0x1f5e8, 0xfe0f), // eye in speech bubble
  cp(0x1f43b, 0x200d, 0x2744, 0xfe0f), // polar bear
  cp(0x1f469, 0x200d, 0x2764, 0xfe0f, 0x200d, 0x1f468), // couple with heart
  cp(0x1f9d4, 0x200d, 0x2642, 0xfe0f), // man with beard
  cp(0x1f3c3, 0x1f3fb, 0x200d, 0x2640, 0xfe0f), // woman running, light skin tone
  cp(0x1f415, 0x200d, 0x1f9ba), // service dog
];

/** Emoji written with U+FE0F to request emoji presentation. */
const FE0F_EMOJI: readonly string[] = [
  cp(0x2764, 0xfe0f), // red heart
  cp(0x263a, 0xfe0f), // smiling face
  cp(0x2714, 0xfe0f), // check mark
  cp(0x26a0, 0xfe0f), // warning
  cp(0x2708, 0xfe0f), // airplane
  cp(0x2600, 0xfe0f), // sun
  cp(0x2122, 0xfe0f), // trade mark
  cp(0x00a9, 0xfe0f), // copyright
];

/** Plain emoji, for variety between sequences. */
const PLAIN_EMOJI: readonly string[] = [cp(0x1f600), cp(0x1f383), cp(0x1f47b), cp(0x1f44d, 0x1f3fd)];

const emojiSequence = fc.constantFrom(...ZWJ_SEQUENCES, ...FE0F_EMOJI, ...PLAIN_EMOJI);
const separator = fc.constantFrom('', '', ' ', '\n', ' ok ');
const emojiText = fc
  .array(fc.tuple(emojiSequence, separator), { minLength: 1, maxLength: 12 })
  .map((parts) => parts.map(([e, s]) => e + s).join(''));

describe('Property 10: emoji sequences are not hidden characters', () => {
  it('scan() returns no findings and sanitize() returns the text unchanged', () => {
    fc.assert(
      fc.property(emojiText, (text) => {
        expect(scan(text)).toEqual([]);
        expect(sanitize(text).clean).toBe(text);
      }),
      { numRuns: 300 },
    );
  });

  it('U+200D and U+FE0F outside emoji sequences are still flagged and removed', () => {
    const smile = cp(0x1f600);
    const cases: [text: string, type: 'zero-width' | 'variation', offset: number][] = [
      ['a\u200db', 'zero-width', 1], // between letters
      ['\u200d' + smile, 'zero-width', 0], // leading
      [smile + '\u200d', 'zero-width', 1], // trailing, nothing to join
      [smile + '\u200d ' + smile, 'zero-width', 1], // followed by a space
      ['x\ufe0f', 'variation', 1], // after a letter
      ['\ufe0f' + smile, 'variation', 0], // leading
      [cp(0x2764, 0xfe0f, 0xfe0f), 'variation', 2], // doubled selector
    ];
    for (const [text, type, offset] of cases) {
      const findings = scan(text);
      expect(findings, JSON.stringify(text)).toEqual([expect.objectContaining({ type, start: offset, end: offset + 1 })]);
      expect(sanitize(text).clean).toBe(Array.from(text).filter((_, i) => i !== offset).join(''));
    }
  });

  it('a doubled ZWJ between emoji is flagged as one run', () => {
    const text = cp(0x1f468, 0x200d, 0x200d, 0x1f469);
    expect(scan(text)).toEqual([expect.objectContaining({ type: 'zero-width', start: 1, end: 3 })]);
  });
});
