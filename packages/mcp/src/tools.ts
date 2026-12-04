import { collectFiles, scanFile, atOrAbove, SEVERITIES, type FileFinding } from '@phantasmsoc/cli';
import { sanitize, scan, type Finding } from '@phantasmsoc/scanner-core';

export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const ok = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
});

export function scanText(text: string): ToolResult {
  const findings: Finding[] = scan(text);
  return ok({ clean: findings.length === 0, findings });
}

export function sanitizeText(text: string): ToolResult {
  const { clean, removed } = sanitize(text);
  return ok({ clean, removed, rescan: scan(clean) });
}

export function scanPath(path: string, severity: Finding['severity'] = 'critical'): ToolResult {
  try {
    const files = collectFiles(path);
    const findings: FileFinding[] = files.flatMap((f) => scanFile(f));
    return ok({
      filesScanned: files.length,
      failing: findings.filter((f) => atOrAbove(f, severity)).length,
      severity,
      findings,
    });
  } catch (e) {
    return {
      content: [{ type: 'text', text: `Cannot scan ${path}: ${e instanceof Error ? e.message : String(e)}` }],
      isError: true,
    };
  }
}

export { SEVERITIES };
