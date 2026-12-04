import type { Finding } from '@phantasmsoc/scanner-core';
import { codePointsOf } from './reveal';

export type DiffEntry = { codePoint: number; type: Finding['type']; offset: number };

/** One entry per removed code point. Homoglyph Findings are kept by `sanitize`, so they add none. */
export function buildDiff(documentText: string, removed: readonly Finding[]): DiffEntry[] {
  const cps = codePointsOf(documentText);
  const entries: DiffEntry[] = [];
  for (const f of removed) {
    if (f.type === 'homoglyph') continue;
    for (let offset = f.start; offset < f.end && offset < cps.length; offset++) {
      entries.push({ codePoint: cps[offset]!.codePointAt(0)!, type: f.type, offset });
    }
  }
  return entries;
}

/** Reinsert every removed code point at its original offset. */
export function reconstruct(clean: string, diff: readonly DiffEntry[]): string {
  const kept = codePointsOf(clean);
  const total = kept.length + diff.length;
  const byOffset = new Map(diff.map((d) => [d.offset, d.codePoint] as const));
  const out: string[] = [];
  let k = 0;
  for (let i = 0; i < total; i++) {
    const cp = byOffset.get(i);
    out.push(cp !== undefined ? String.fromCodePoint(cp) : (kept[k++] ?? ''));
  }
  return out.join('');
}

export function formatCodePoint(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}