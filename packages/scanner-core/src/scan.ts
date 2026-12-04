import { walkCodePoints } from './codepoints';
import { findHomoglyphs } from './homoglyph';
import type { Finding } from './ranges';
import { detectRuns } from './runs';

/**
 * Scan raw (unnormalized) text for hidden Unicode characters and homoglyph
 * words. Returns Findings sorted ascending by `start`; `[]` when none found.
 * Pure: performs no I/O.
 */
export function scan(text: string): Finding[] {
  const records = walkCodePoints(text);
  const findings = [...detectRuns(records), ...findHomoglyphs(records)];
  findings.sort((a, b) => a.start - b.start);
  return findings;
}
