import type { CodePointRecord } from './codepoints';

const ZWJ = 0x200d;
const EMOJI_PRESENTATION = 0xfe0f;
const EXTENDED_PICTOGRAPHIC = /^\p{Extended_Pictographic}$/u;

function isExtendedPictographic(record: CodePointRecord | undefined): boolean {
  if (!record || record.isLoneSurrogate || record.codePoint < 0xa9) return false;
  return EXTENDED_PICTOGRAPHIC.test(String.fromCodePoint(record.codePoint));
}

/** Skin-tone modifiers U+1F3FB..U+1F3FF, which may sit between an emoji and a ZWJ. */
function isEmojiModifier(record: CodePointRecord | undefined): boolean {
  return record !== undefined && record.codePoint >= 0x1f3fb && record.codePoint <= 0x1f3ff;
}

/**
 * Mark the U+FE0F and U+200D code points that belong to an emoji sequence, so
 * they are not reported as hidden characters:
 *
 * - U+FE0F directly after an Extended_Pictographic character.
 * - U+200D between two emoji: preceded by an Extended_Pictographic character,
 *   a skin-tone modifier, or an allowed U+FE0F, and followed by an
 *   Extended_Pictographic character.
 *
 * Every other U+FE0F and U+200D stays a hidden character. Only the original
 * neighbours decide, never characters that sanitizing would remove, so
 * sanitized output keeps exactly the joiners marked here.
 */
export function emojiJoinerMask(records: readonly CodePointRecord[]): Uint8Array {
  const allowed = new Uint8Array(records.length);
  for (let i = 1; i < records.length; i++) {
    const cp = records[i]!.codePoint;
    if (cp === EMOJI_PRESENTATION) {
      if (isExtendedPictographic(records[i - 1])) allowed[i] = 1;
    } else if (cp === ZWJ) {
      const prev = records[i - 1];
      const prevIsEmoji =
        isExtendedPictographic(prev) ||
        isEmojiModifier(prev) ||
        (prev?.codePoint === EMOJI_PRESENTATION && allowed[i - 1] === 1);
      if (prevIsEmoji && isExtendedPictographic(records[i + 1])) allowed[i] = 1;
    }
  }
  return allowed;
}
