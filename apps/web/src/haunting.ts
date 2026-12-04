import type { Finding } from '@phantasmsoc/scanner-core';

export type HauntingLevel = 'clean' | 'info' | 'warn' | 'critical';

const RANK: Record<Finding['severity'], number> = { info: 1, warn: 2, critical: 3 };

/** Status line driven only by Findings, e.g. "1 HAUNTING DETECTED · CRITICAL". */
export function hauntingStatus(findings: readonly Finding[]): { text: string; level: HauntingLevel } {
  if (findings.length === 0) return { text: 'NO HAUNTINGS DETECTED · CLEAN', level: 'clean' };
  let top: Finding['severity'] = 'info';
  for (const f of findings) if (RANK[f.severity] > RANK[top]) top = f.severity;
  const n = findings.length;
  return { text: `${n} HAUNTING${n === 1 ? '' : 'S'} DETECTED · ${top.toUpperCase()}`, level: top };
}

/** Vignette darkness in [0, 0.9]: zero without critical Findings, darker with each one. */
export function vignetteStrength(findings: readonly Finding[]): number {
  const critical = findings.filter((f) => f.severity === 'critical').length;
  if (critical === 0) return 0;
  return Math.min(0.9, 0.5 + 0.15 * (critical - 1));
}

const HIDDEN: ReadonlySet<Finding['type']> = new Set(['tag', 'zero-width', 'bidi', 'variation', 'surrogate']);

/**
 * UV lamp intensity on the Light table, in [0, 1]: zero without hidden-character
 * Findings (a clean file stays dim), brighter with each one, capped at 1.
 */
export function uvIntensity(findings: readonly Finding[]): number {
  const hidden = findings.filter((f) => HIDDEN.has(f.type)).length;
  if (hidden === 0) return 0;
  return Math.min(1, 0.55 + 0.15 * (hidden - 1));
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * One-line Findings summary. Hidden-character Findings that decode to text
 * (tag runs, decodable variation runs) count as hidden instructions, the other
 * hidden-character Findings as hidden characters, and homoglyph Findings as
 * lookalike letters. Each count is a number of Findings, e.g.
 * "1 hidden instruction · critical", "2 lookalike letters · warn",
 * or "No hidden instructions" when there are none.
 */
export function findingsSummary(findings: readonly Finding[]): { text: string; level: HauntingLevel } {
  const { level } = hauntingStatus(findings);
  if (findings.length === 0) return { text: 'No hidden instructions', level };
  const hidden = findings.filter((f) => HIDDEN.has(f.type));
  const instructions = hidden.filter((f) => f.decoded !== undefined).length;
  const characters = hidden.length - instructions;
  const lookalikes = findings.filter((f) => f.type === 'homoglyph').length;
  const parts = [
    instructions > 0 ? count(instructions, 'hidden instruction', 'hidden instructions') : '',
    characters > 0 ? count(characters, 'hidden character', 'hidden characters') : '',
    lookalikes > 0 ? count(lookalikes, 'lookalike letter', 'lookalike letters') : '',
  ].filter(Boolean);
  return { text: `${parts.join(' · ')} · ${level}`, level };
}
