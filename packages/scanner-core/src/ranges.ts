export type Finding = {
  type: 'tag' | 'zero-width' | 'bidi' | 'variation' | 'homoglyph' | 'surrogate';
  /** Code point offset. */
  start: number;
  /** Exclusive code point offset. */
  end: number;
  /** For tag, variation and homoglyph findings. */
  decoded?: string;
  severity: 'info' | 'warn' | 'critical';
};

export type HiddenType = 'tag' | 'zero-width' | 'bidi' | 'variation' | 'surrogate';

/**
 * Classify a code point as a Hidden_Character type, or `undefined` if visible.
 * Code points in U+D800–U+DFFF only occur as lone or interleaved surrogate
 * code units (valid pairs are combined into one astral code point by the walk).
 */
export function classify(codePoint: number): HiddenType | undefined {
  if (codePoint >= 0xe0000 && codePoint <= 0xe007f) return 'tag';
  if ((codePoint >= 0x200b && codePoint <= 0x200d) || codePoint === 0x2060 || codePoint === 0xfeff) {
    return 'zero-width';
  }
  if ((codePoint >= 0x202a && codePoint <= 0x202e) || (codePoint >= 0x2066 && codePoint <= 0x2069)) {
    return 'bidi';
  }
  if ((codePoint >= 0xfe00 && codePoint <= 0xfe0f) || (codePoint >= 0xe0100 && codePoint <= 0xe01ef)) {
    return 'variation';
  }
  if (codePoint >= 0xd800 && codePoint <= 0xdfff) return 'surrogate';
  return undefined;
}
