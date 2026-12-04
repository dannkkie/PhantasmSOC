import { atOrAbove, collectFiles, scanFile, SEVERITIES, type FileFinding, type Severity } from './files';

export type CliIO = { out: (line: string) => void; err: (line: string) => void };

const USAGE = 'Usage: phantasm scan <path> [--severity info|warn|critical]';

function describe(f: FileFinding): string {
  const text = f.decoded !== undefined ? JSON.stringify(f.decoded) : '(no decoded text)';
  return `${f.file}:${f.line}  ${f.type}  ${f.severity}  ${text}`;
}

/** Exit codes: 0 clean or below threshold, 1 finding at or above threshold, 2 usage or I/O error. */
export function runCli(argv: readonly string[], io: CliIO): number {
  const args = [...argv];
  if (args.shift() !== 'scan') {
    io.err(USAGE);
    return 2;
  }
  let severity: Severity = 'critical';
  const paths: string[] = [];
  while (args.length > 0) {
    const arg = args.shift()!;
    let value: string | undefined;
    if (arg === '--severity') value = args.shift();
    else if (arg.startsWith('--severity=')) value = arg.slice('--severity='.length);
    else if (arg.startsWith('--')) {
      io.err(`Unknown option ${arg}\n${USAGE}`);
      return 2;
    } else {
      paths.push(arg);
      continue;
    }
    if (!SEVERITIES.includes(value as Severity)) {
      io.err(`--severity must be one of: ${SEVERITIES.join(', ')}`);
      return 2;
    }
    severity = value as Severity;
  }
  if (paths.length !== 1) {
    io.err(USAGE);
    return 2;
  }

  let files: string[];
  try {
    files = collectFiles(paths[0]!);
  } catch (e) {
    io.err(`Cannot read ${paths[0]}: ${e instanceof Error ? e.message : String(e)}`);
    return 2;
  }

  let total = 0;
  let failing = 0;
  for (const file of files) {
    let findings: FileFinding[];
    try {
      findings = scanFile(file);
    } catch (e) {
      io.err(`Cannot read ${file}: ${e instanceof Error ? e.message : String(e)}`);
      return 2;
    }
    for (const f of findings) {
      io.out(describe(f));
      total++;
      if (atOrAbove(f, severity)) failing++;
    }
  }
  io.out(`Scanned ${files.length} file(s): ${total} finding(s), ${failing} at or above ${severity}.`);
  return failing > 0 ? 1 : 0;
}

export * from './files';
