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

/** One-line Findings summary, e.g. "1 hidden instruction · critical" or "No hidden instructions". */
export function findingsSummary(findings: readonly Finding[]): { text: string; level: HauntingLevel } {
  const { level } = hauntingStatus(findings);
  if (findings.length === 0) return { text: 'No hidden instructions', level };
  const n = findings.length;
  return { text: `${n} hidden instruction${n === 1 ? '' : 's'} · ${level}`, level };
}
