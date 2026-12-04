import type { Finding } from '@phantasmsoc/scanner-core';

/** Split into code points the same way scanner-core does: lone surrogates stay single units. */
export function codePointsOf(text: string): string[] {
  return Array.from(text);
}

function hex(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Text to show when a Finding is revealed: its decoded text when present,
 * otherwise "{type} U+XXXX ..." for every code point in [start, end).
 * Accepts the Document text or its precomputed code points.
 */
export function revealText(document: string | readonly string[], finding: Finding): string {
  if (finding.decoded !== undefined) return finding.decoded;
  const cps = typeof document === 'string' ? codePointsOf(document) : document;
  const codes = cps.slice(finding.start, finding.end).map((ch) => hex(ch.codePointAt(0) ?? 0));
  return [finding.type, ...codes].join(' ');
}