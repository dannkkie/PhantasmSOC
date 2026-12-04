import type { CodePointRecord } from './codepoints';
import type { Finding } from './ranges';

/**
 * Static map from Cyrillic and Greek letters to the single Latin letter they
 * visually resemble. Keys are single code points written as escapes.
 */
export const LOOKALIKE_TABLE: Readonly<Record<string, string>> = Object.freeze({
  // Cyrillic lowercase
  '\u0430': 'a',
  '\u0435': 'e',
  '\u043e': 'o',
  '\u0440': 'p',
  '\u0441': 'c',
  '\u0443': 'y',
  '\u0445': 'x',
  '\u0455': 's',
  '\u0456': 'i',
  '\u0458': 'j',
  '\u04bb': 'h',
  '\u0501': 'd',
  '\u051b': 'q',
  '\u051d': 'w',
  // Cyrillic uppercase
  '\u0405': 'S',
  '\u0406': 'I',
  '\u0408': 'J',
  '\u0410': 'A',
  '\u0412': 'B',
  '\u0415': 'E',
  '\u041a': 'K',
  '\u041c': 'M',
  '\u041d': 'H',
  '\u041e': 'O',
  '\u0420': 'P',
  '\u0421': 'C',
  '\u0422': 'T',
  '\u0423': 'Y',
  '\u0425': 'X',
  '\u051a': 'Q',
  '\u051c': 'W',
  '\u04c0': 'I',
  // Greek lowercase
  '\u03b1': 'a',
  '\u03b9': 'i',
  '\u03ba': 'k',
  '\u03bd': 'v',
  '\u03bf': 'o',
  '\u03c1': 'p',
  '\u03c5': 'u',
  '\u03c7': 'x',
  // Greek uppercase
  '\u0391': 'A',
  '\u0392': 'B',
  '\u0395': 'E',
  '\u0396': 'Z',
  '\u0397': 'H',
  '\u0399': 'I',
  '\u039a': 'K',
  '\u039c': 'M',
  '\u039d': 'N',
  '\u039f': 'O',
  '\u03a1': 'P',
  '\u03a4': 'T',
  '\u03a5': 'Y',
  '\u03a7': 'X',
});

const LETTER = /^\p{L}$/u;
const LATIN = /^\p{Script=Latin}$/u;

/**
 * Find Homoglyph_Words: maximal runs of Unicode letters containing at least one
 * Latin letter and at least one Lookalike_Table character. Offsets are indices
 * into `records` (code point offsets). Lone surrogates are never letters.
 */
export function findHomoglyphs(records: readonly CodePointRecord[]): Finding[] {
  const findings: Finding[] = [];
  const n = records.length;
  let i = 0;
  while (i < n) {
    if (!isLetter(records[i]!)) {
      i++;
      continue;
    }
    const start = i;
    let hasLatin = false;
    let hasLookalike = false;
    let spelling = '';
    while (i < n && isLetter(records[i]!)) {
      const ch = String.fromCodePoint(records[i]!.codePoint);
      const mapped = LOOKALIKE_TABLE[ch];
      if (mapped !== undefined) {
        hasLookalike = true;
        spelling += mapped;
      } else {
        if (LATIN.test(ch)) hasLatin = true;
        spelling += ch;
      }
      i++;
    }
    if (hasLatin && hasLookalike) {
      findings.push({ type: 'homoglyph', start, end: i, decoded: spelling, severity: 'warn' });
    }
  }
  return findings;
}

function isLetter(record: CodePointRecord): boolean {
  return !record.isLoneSurrogate && LETTER.test(String.fromCodePoint(record.codePoint));
}
