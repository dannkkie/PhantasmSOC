import fc from 'fast-check';
import { LOOKALIKE_TABLE } from '../src/homoglyph';

/** Printable ASCII, U+0020..U+007E. */
export const printableAsciiChar: fc.Arbitrary<string> = fc
  .integer({ min: 0x20, max: 0x7e })
  .map((c) => String.fromCharCode(c));

/** Printable ASCII strings (may be empty). */
export const printableAscii: fc.Arbitrary<string> = fc
  .array(printableAsciiChar, { maxLength: 40 })
  .map((a) => a.join(''));

/** Non-empty printable ASCII strings. */
export const nonEmptyPrintableAscii: fc.Arbitrary<string> = fc
  .array(printableAsciiChar, { minLength: 1, maxLength: 40 })
  .map((a) => a.join(''));

/** ASCII strings over the full 0..127 range, non-empty (tag runs can carry any ASCII byte). */
export const asciiString: fc.Arbitrary<string> = fc
  .array(fc.integer({ min: 0, max: 0x7f }), { minLength: 1, maxLength: 40 })
  .map((a) => String.fromCharCode(...a));

const HIDDEN_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0xe0000, 0xe007f], // tag
  [0x200b, 0x200d], // zero-width
  [0x2060, 0x2060],
  [0xfeff, 0xfeff],
  [0x202a, 0x202e], // bidi
  [0x2066, 0x2069],
  [0xfe00, 0xfe0f], // variation
  [0xe0100, 0xe01ef],
  [0xd800, 0xdfff], // surrogates
];

const LOOKALIKE_CODE_POINTS: ReadonlySet<number> = new Set(
  Object.keys(LOOKALIKE_TABLE).map((k) => k.codePointAt(0)!),
);

function isHiddenCodePoint(cp: number): boolean {
  return HIDDEN_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
}

/** A single Visible_Character that is not in the Lookalike_Table (never hidden, never a surrogate). */
export const carrierChar: fc.Arbitrary<string> = fc
  .oneof(
    { weight: 6, arbitrary: fc.integer({ min: 0x20, max: 0x7e }) },
    { weight: 1, arbitrary: fc.constantFrom(0x09, 0x0a, 0x0d) },
    { weight: 2, arbitrary: fc.integer({ min: 0xa0, max: 0x24f }) }, // Latin-1 / Latin Extended
    { weight: 2, arbitrary: fc.integer({ min: 0x370, max: 0x52f }) }, // Greek / Cyrillic
    { weight: 1, arbitrary: fc.integer({ min: 0x4e00, max: 0x4fff }) }, // CJK
    { weight: 1, arbitrary: fc.integer({ min: 0x1f300, max: 0x1f5ff }) }, // emoji (astral)
    { weight: 1, arbitrary: fc.integer({ min: 0x2000, max: 0x206f }) }, // general punctuation
  )
  .filter((cp) => !isHiddenCodePoint(cp) && !LOOKALIKE_CODE_POINTS.has(cp))
  .map((cp) => String.fromCodePoint(cp));

/** Carrier text of Visible_Characters not in the Lookalike_Table (may be empty). */
export const carrierText: fc.Arbitrary<string> = fc
  .array(carrierChar, { maxLength: 40 })
  .map((a) => a.join(''));

/** Encode an ASCII string as a Tag_Run: each char becomes U+E0000 + code. */
export function encodeTagRun(ascii: string): string {
  let out = '';
  for (let i = 0; i < ascii.length; i++) {
    out += String.fromCodePoint(0xe0000 + ascii.charCodeAt(i));
  }
  return out;
}

/** Encode printable ASCII as variation selectors: 0-15 -> U+FE00.., 16-255 -> U+E0100... */
export function encodeVariationRun(ascii: string): string {
  let out = '';
  for (let i = 0; i < ascii.length; i++) {
    const b = ascii.charCodeAt(i);
    out += String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + (b - 16));
  }
  return out;
}

/** Carrier text split around an insertion point: [prefix, suffix]. */
export const carrierSplit: fc.Arbitrary<[string, string]> = fc.tuple(carrierText, carrierText);

/** Hide `payload` (already encoded) inside a carrier at a generated position. */
export function embed(prefix: string, run: string, suffix: string): string {
  return prefix + run + suffix;
}

/** Latin letters that have at least one lookalike in the table. */
const LATIN_TO_LOOKALIKES: ReadonlyMap<string, readonly string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const [k, v] of Object.entries(LOOKALIKE_TABLE)) {
    const list = m.get(v) ?? [];
    list.push(k);
    m.set(v, list);
  }
  return m;
})();

const SUBSTITUTABLE = [...LATIN_TO_LOOKALIKES.keys()];

/**
 * A Latin word with at least one letter replaced by a lookalike. The word keeps
 * at least one untouched Latin letter so it qualifies as a Homoglyph_Word.
 * `original` is the Latin spelling the scanner should report in `decoded`.
 */
export const homoglyphWord: fc.Arbitrary<{ original: string; substituted: string }> = fc
  .array(fc.constantFrom(...SUBSTITUTABLE), { minLength: 2, maxLength: 12 })
  .chain((letters) =>
    fc
      .tuple(
        fc.array(fc.boolean(), { minLength: letters.length, maxLength: letters.length }),
        fc.array(fc.nat(), { minLength: letters.length, maxLength: letters.length }),
        fc.nat({ max: letters.length - 1 }),
        fc.nat({ max: letters.length - 1 }),
      )
      .map(([flags, picks, forceSub, forceKeep]) => {
        const keep = forceKeep;
        const sub = forceSub === keep ? (forceSub + 1) % letters.length : forceSub;
        let substituted = '';
        letters.forEach((ch, i) => {
          const options = LATIN_TO_LOOKALIKES.get(ch)!;
          const doSub = i === sub || (i !== keep && flags[i]);
          substituted += doSub ? options[picks[i]! % options.length]! : ch;
        });
        return { original: letters.join(''), substituted };
      }),
  );

/** A non-letter separator so a homoglyph word stays maximal when embedded. */
export const wordSeparator: fc.Arbitrary<string> = fc.constantFrom(' ', '.', ',', '-', '\n', '1');

const HIDDEN_SAMPLES: readonly string[] = [
  '\u200b',
  '\u200c',
  '\u200d',
  '\u2060',
  '\ufeff',
  '\u202a',
  '\u202e',
  '\u2066',
  '\u2069',
  '\ufe00',
  '\ufe0f',
  String.fromCodePoint(0xe0100),
  String.fromCodePoint(0xe01ef),
  String.fromCodePoint(0xe0000),
  String.fromCodePoint(0xe0041),
  String.fromCodePoint(0xe007f),
];

const LONE_SURROGATES: readonly string[] = ['\ud800', '\udbff', '\udc00', '\udfff', '\ud83d', '\ude00'];

const hiddenPiece: fc.Arbitrary<string> = fc.constantFrom(...HIDDEN_SAMPLES);
const loneSurrogatePiece: fc.Arbitrary<string> = fc.constantFrom(...LONE_SURROGATES);
const homoglyphPiece: fc.Arbitrary<string> = homoglyphWord.map((w) => w.substituted);

/**
 * Arbitrary strings mixing carrier text, hidden characters (including adjacent
 * runs), lone surrogates (which may sit next to each other or around hidden
 * characters) and homoglyph words.
 */
export const mixedText: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      { weight: 4, arbitrary: carrierText },
      { weight: 3, arbitrary: hiddenPiece },
      { weight: 2, arbitrary: loneSurrogatePiece },
      { weight: 2, arbitrary: homoglyphPiece },
      { weight: 1, arbitrary: asciiString.map(encodeTagRun) },
      { weight: 1, arbitrary: nonEmptyPrintableAscii.map(encodeVariationRun) },
    ),
    { maxLength: 12 },
  )
  .map((a) => a.join(''));
