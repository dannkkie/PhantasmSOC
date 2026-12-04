import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { scan, type Finding } from '@phantasmsoc/scanner-core';

export type Severity = Finding['severity'];
export const SEVERITIES: readonly Severity[] = ['info', 'warn', 'critical'];

const EXTENSIONS = new Set(['.md', '.txt', '.json', '.html']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage']);

export function isSupportedFile(path: string): boolean {
  return EXTENSIONS.has(extname(path).toLowerCase()) || basename(path) === 'AGENTS.md';
}

/** Returns supported files under `path` (a file or a directory), sorted. Throws if `path` is missing. */
export function collectFiles(path: string): string[] {
  const stat = statSync(path);
  if (stat.isFile()) return isSupportedFile(path) ? [path] : [];
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(full);
      } else if (entry.isFile() && isSupportedFile(full)) {
        out.push(full);
      }
    }
  };
  walk(path);
  return out.sort();
}

export type FileFinding = Finding & { file: string; line: number };

/** Scan one file's raw text. Line numbers are 1-based; offsets stay code point offsets. */
export function scanFile(file: string): FileFinding[] {
  const text = readFileSync(file, 'utf8');
  return withLines(file, text, scan(text));
}

export function withLines(file: string, text: string, findings: Finding[]): FileFinding[] {
  // Findings are sorted by start; walk code points once, tracking the line.
  const result: FileFinding[] = [];
  let line = 1;
  let cp = 0;
  let k = 0;
  const flush = (): void => {
    while (k < findings.length && findings[k]!.start === cp) {
      result.push({ ...findings[k]!, file, line });
      k++;
    }
  };
  for (const ch of text) {
    flush();
    if (ch === '\n') line++;
    cp++;
  }
  flush();
  return result;
}

export function atOrAbove(finding: Finding, threshold: Severity): boolean {
  return SEVERITIES.indexOf(finding.severity) >= SEVERITIES.indexOf(threshold);
}
