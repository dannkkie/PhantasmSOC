export type CodePointRecord = {
  /** Code point value. For a lone surrogate this is the surrogate code unit itself. */
  codePoint: number;
  /** Index of the first UTF-16 code unit of this code point in the input string. */
  codeUnitStart: number;
  /** True when the code point is an unpaired or interleaved surrogate code unit. */
  isLoneSurrogate: boolean;
};

/**
 * Decode a UTF-16 string into code point records by reading code units directly.
 * Valid high+low pairs become one astral code point. Any other surrogate code
 * unit becomes its own record with `isLoneSurrogate: true`. Never normalizes
 * and never throws, whatever the input.
 */
export function walkCodePoints(text: string): CodePointRecord[] {
  const records: CodePointRecord[] = [];
  const length = text.length;
  let i = 0;
  while (i < length) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = i + 1 < length ? text.charCodeAt(i + 1) : -1;
      if (next >= 0xdc00 && next <= 0xdfff) {
        records.push({
          codePoint: 0x10000 + ((unit - 0xd800) << 10) + (next - 0xdc00),
          codeUnitStart: i,
          isLoneSurrogate: false,
        });
        i += 2;
        continue;
      }
      records.push({ codePoint: unit, codeUnitStart: i, isLoneSurrogate: true });
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      records.push({ codePoint: unit, codeUnitStart: i, isLoneSurrogate: true });
    } else {
      records.push({ codePoint: unit, codeUnitStart: i, isLoneSurrogate: false });
    }
    i += 1;
  }
  return records;
}
