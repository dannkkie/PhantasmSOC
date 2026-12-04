import { walkCodePoints } from './codepoints';
import type { Finding } from './ranges';
import { scan } from './scan';

/**
 * Remove every code unit inside a hidden Finding span in a single pass.
 * Homoglyph spans are kept. `removed` is exactly `scan(text)`, with offsets
 * relative to the original text. Pure: performs no I/O.
 */
export function sanitize(text: string): { clean: string; removed: Finding[] } {
  const removed = scan(text);
  const records = walkCodePoints(text);

  // Finding offsets are code point indices into `records`.
  const drop = new Uint8Array(records.length);
  for (const f of removed) {
    if (f.type === 'homoglyph') continue;
    drop.fill(1, f.start, Math.min(f.end, records.length));
  }

  let clean = '';
  let copyFrom = 0; // code unit index where the pending kept segment starts
  let keeping = false;
  for (let i = 0; i < records.length; i++) {
    const unitStart = records[i]!.codeUnitStart;
    if (drop[i]) {
      if (keeping) {
        clean += text.slice(copyFrom, unitStart);
        keeping = false;
      }
    } else if (!keeping) {
      copyFrom = unitStart;
      keeping = true;
    }
  }
  if (keeping) clean += text.slice(copyFrom);

  return { clean, removed };
}
