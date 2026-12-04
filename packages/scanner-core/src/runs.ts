import type { CodePointRecord } from './codepoints';
import { emojiJoinerMask } from './emoji';
import { classify, type Finding, type HiddenType } from './ranges';

function severityFor(type: HiddenType, codePoints: number[], start: number): Finding['severity'] {
  if (type === 'tag' || type === 'bidi') return 'critical';
  if (type === 'zero-width' && start === 0 && codePoints.length === 1 && codePoints[0] === 0xfeff) {
    return 'info';
  }
  return 'warn';
}

function decodeTag(codePoints: number[]): string {
  let out = '';
  for (const cp of codePoints) out += String.fromCharCode(cp - 0xe0000);
  return out;
}

/** Returns the decoded string, or undefined if any selector is not a printable ASCII byte. */
function decodeVariation(codePoints: number[]): string | undefined {
  let out = '';
  for (const cp of codePoints) {
    const byte = cp <= 0xfe0f ? cp - 0xfe00 : cp - 0xe0100 + 16;
    if (byte < 0x20 || byte > 0x7e) return undefined;
    out += String.fromCharCode(byte);
  }
  return out;
}

/**
 * Merge maximal adjacent same-type Hidden_Characters into Findings.
 * `start`/`end` are code point offsets (indexes into `records`).
 */
export function detectRuns(records: readonly CodePointRecord[]): Finding[] {
  const findings: Finding[] = [];
  const length = records.length;
  let i = 0;
  const emojiJoiners = emojiJoinerMask(records);
  const types = records.map((r, idx) => (emojiJoiners[idx] ? undefined : classify(r.codePoint)));
  while (i < length) {
    const type = types[i];
    if (type === undefined) {
      i += 1;
      continue;
    }
    const start = i;
    const codePoints: number[] = [];
    while (i < length && types[i] === type) {
      codePoints.push(records[i]?.codePoint ?? 0);
      i += 1;
    }
    const finding: Finding = {
      type,
      start,
      end: i,
      severity: severityFor(type, codePoints, start),
    };
    if (type === 'tag') {
      finding.decoded = decodeTag(codePoints);
    } else if (type === 'variation') {
      const decoded = decodeVariation(codePoints);
      if (decoded !== undefined) finding.decoded = decoded;
    }
    findings.push(finding);
  }
  return findings;
}
