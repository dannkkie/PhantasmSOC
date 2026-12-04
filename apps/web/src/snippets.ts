// Copyable sanitizers. Both remove the same code point ranges that
// scanner-core reports as hidden characters, iterating by code point.

export const TS_SNIPPET = String.raw`/**
 * Remove hidden Unicode characters: tag characters, zero-width characters,
 * bidi controls, variation selectors and lone surrogates.
 * Iterates by code point, so valid surrogate pairs stay intact.
 */
export function removeHiddenCharacters(text: string): string {
  let out = '';
  for (const ch of text) {
    if (!isHidden(ch.codePointAt(0)!)) out += ch;
  }
  return out;
}

function isHidden(cp: number): boolean {
  return (
    (cp >= 0xe0000 && cp <= 0xe007f) || // tag characters
    (cp >= 0x200b && cp <= 0x200d) || cp === 0x2060 || cp === 0xfeff || // zero-width
    (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069) || // bidi controls
    (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef) || // variation selectors
    (cp >= 0xd800 && cp <= 0xdfff) // lone surrogates
  );
}
`;

export const PYTHON_SNIPPET = String.raw`# Remove hidden Unicode characters: tag characters, zero-width characters,
# bidi controls, variation selectors and lone surrogates.
# Python strings iterate by code point.
HIDDEN_RANGES = (
    (0xE0000, 0xE007F),  # tag characters
    (0x200B, 0x200D), (0x2060, 0x2060), (0xFEFF, 0xFEFF),  # zero-width
    (0x202A, 0x202E), (0x2066, 0x2069),  # bidi controls
    (0xFE00, 0xFE0F), (0xE0100, 0xE01EF),  # variation selectors
    (0xD800, 0xDFFF),  # lone surrogates
)


def remove_hidden_characters(text: str) -> str:
    return "".join(
        ch for ch in text
        if not any(lo <= ord(ch) <= hi for lo, hi in HIDDEN_RANGES)
    )
`;