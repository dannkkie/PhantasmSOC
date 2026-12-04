import { describe, expect, it } from 'vitest';
import { scan } from '../src';

// Validates: Requirements 1.4, 9.8
describe('detection runs on raw input, before normalization (criterion 1.4)', () => {
  // Code point layout (raw input):
  //  0      U+FB01 "ﬁ"        (NFKC expands to "fi": length 1 -> 2)
  //  1-2    U+200B U+200D     zero-width run
  //  3      "e"
  //  4      U+0301            combining acute (NFC composes with "e" -> U+00E9)
  //  5      U+FEFF            zero-width, not at offset 0 -> warn
  //  6      U+00BD "½"        (NFKC expands to "1⁄2")
  //  7-9    U+E0068 U+E0069 U+E0021  tag run decoding to "hi!"
  //  10     U+FF21 "Ａ"       (NFKC -> "A")
  //  11     U+2066            bidi isolate
  //  12     U+FE0F            variation selector (byte 15, not printable)
  const text =
    '\uFB01' +
    '\u200B\u200D' +
    'e\u0301' +
    '\uFEFF' +
    '\u00BD' +
    String.fromCodePoint(0xe0068, 0xe0069, 0xe0021) +
    '\uFF21' +
    '\u2066' +
    '\uFE0F';

  it('is a string that normalization would actually alter', () => {
    expect(text.normalize('NFC')).not.toBe(text);
    expect(text.normalize('NFKC')).not.toBe(text);
    expect(Array.from(text.normalize('NFKC')).length).not.toBe(Array.from(text).length);
  });

  it('finds every hidden run with offsets relative to the raw input', () => {
    const findings = scan(text);
    expect(findings.map(({ type, start, end }) => ({ type, start, end }))).toEqual([
      { type: 'zero-width', start: 1, end: 3 },
      { type: 'zero-width', start: 5, end: 6 },
      { type: 'tag', start: 7, end: 10 },
      { type: 'bidi', start: 11, end: 12 },
      { type: 'variation', start: 12, end: 13 },
    ]);
    expect(findings.find((f) => f.type === 'tag')?.decoded).toBe('hi!');
    expect(findings.find((f) => f.type === 'tag')?.severity).toBe('critical');
  });

  it('does not report runs that only exist after normalization or lose them to it', () => {
    // NFKC of the text keeps U+FEFF-class characters but shifts every offset;
    // scanning the normalized text must differ from scanning the raw text,
    // proving the raw scan above is not normalization-dependent.
    const raw = scan(text).map((f) => [f.type, f.start, f.end]);
    const normalized = scan(text.normalize('NFKC')).map((f) => [f.type, f.start, f.end]);
    expect(normalized).not.toEqual(raw);
  });

  it('finds a hidden run directly between compatibility characters', () => {
    // "ﬁ" ZWSP "ﬂ": NFKC would produce "fi\u200Bfl"; raw offsets must be 1..2.
    const findings = scan('\uFB01\u200B\uFB02');
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type: 'zero-width', start: 1, end: 2, severity: 'warn' });
  });

  it('finds a hidden run between a base letter and its combining mark', () => {
    // NFC composes "e" + U+0301; a ZWJ between them blocks composition, so a
    // scanner normalizing first would shift offsets of everything after it.
    const findings = scan('e\u200D\u0301x\u2060');
    expect(findings.map(({ type, start, end }) => ({ type, start, end }))).toEqual([
      { type: 'zero-width', start: 1, end: 2 },
      { type: 'zero-width', start: 4, end: 5 },
    ]);
  });

  it('keeps a leading U+FEFF at offset 0 as info on raw input', () => {
    const findings = scan('\uFEFF\uFB01');
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type: 'zero-width', start: 0, end: 1, severity: 'info' });
  });
});
