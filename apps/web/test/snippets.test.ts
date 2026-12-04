import { spawnSync } from 'node:child_process';
import { sanitize, scan } from '@phantasmsoc/scanner-core';
import fc from 'fast-check';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { classify } from '../../../packages/scanner-core/src/ranges';
import { buildDiff, reconstruct } from '../src/diff';
import { FIXTURES } from '../src/fixtures';
import { GUARDRAILS_CONFIG, GUARDRAILS_LABEL } from '../src/guardrails';
import { PYTHON_SNIPPET, TS_SNIPPET } from '../src/snippets';

type TsSnippet = { removeHiddenCharacters(t: string): string; isHidden(cp: number): boolean };

function loadTsSnippet(): TsSnippet {
  const js = ts
    .transpileModule(TS_SNIPPET, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
    .outputText.replace(/^export /gm, '');
  return new Function(`${js}\nreturn { removeHiddenCharacters, isHidden };`)();
}

/** `(0xLO, 0xHI)` pairs inside the Python tuple assigned to `name`. */
function pythonTable(name: string): [number, number][] {
  const block = PYTHON_SNIPPET.match(new RegExp(`^${name} = \\(\\n([\\s\\S]*?)^\\)`, 'm'))?.[1] ?? '';
  return [...block.matchAll(/\(0x([0-9A-F]+), 0x([0-9A-F]+)\)/g)].map((m) => [parseInt(m[1]!, 16), parseInt(m[2]!, 16)]);
}

const cp = (...points: number[]): string => String.fromCodePoint(...points);

/** Text mixing emoji sequences, stray joiners and selectors, other hidden characters and letters. */
const emojiMixedText = fc
  .array(
    fc.constantFrom(
      cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467),
      cp(0x1f9d1, 0x1f3fd, 0x200d, 0x1f4bb),
      cp(0x1f3f3, 0xfe0f, 0x200d, 0x1f308),
      cp(0x2764, 0xfe0f),
      cp(0x00a9, 0xfe0f),
      cp(0x1f600),
      cp(0x1f3fb),
      '\u200d',
      '\ufe0f',
      '\u200b',
      '\u202e',
      '\ud800',
      cp(0xe0041),
      'a',
      'é',
      ' ',
      '#',
    ),
    { maxLength: 16 },
  )
  .map((parts) => parts.join(''));

const python = spawnSync('python', ['--version'], { encoding: 'utf8' });
const hasPython = python.status === 0 && /Python 3/.test(python.stdout + python.stderr);

describe('sanitizer snippets', () => {
  it('TypeScript snippet flags exactly the code points the scanner treats as hidden', () => {
    const { isHidden } = loadTsSnippet();
    for (let c = 0; c <= 0x10ffff; c++) {
      if (isHidden(c) !== (classify(c) !== undefined)) throw new Error(`mismatch at U+${c.toString(16)}`);
    }
  });

  it('TypeScript snippet output equals sanitize().clean on fixed samples', () => {
    const { removeHiddenCharacters } = loadTsSnippet();
    const samples = [
      'plain text',
      'a\u200bb\u200dc\u2060d\ufeffe',
      'x\u202eevil\u202c y\u2066z\u2069',
      'emoji 😀 stays, astral tag \u{E0041}\u{E0042} goes',
      'lone \ud800 high and \udc00 low',
      'vs \ufe0f and \u{E0100}',
      'family 👨‍👩‍👧‍👦, flag 🏳️‍🌈, heart ❤️ and ❤️️ doubled',
      ...FIXTURES.map((f) => f.content),
    ];
    for (const s of samples) expect(removeHiddenCharacters(s)).toBe(sanitize(s).clean);
  });

  it('TypeScript snippet output equals sanitize().clean for emoji-heavy text', () => {
    const { removeHiddenCharacters } = loadTsSnippet();
    fc.assert(
      fc.property(emojiMixedText, (text) => {
        expect(removeHiddenCharacters(text)).toBe(sanitize(text).clean);
      }),
      { numRuns: 500 },
    );
  });

  it('Python snippet lists the same hidden ranges as the scanner', () => {
    const ranges = pythonTable('HIDDEN_RANGES');
    expect(ranges.length).toBeGreaterThan(0);
    for (let c = 0; c <= 0x10ffff; c++) {
      const inPython = ranges.some(([lo, hi]) => c >= lo && c <= hi);
      if (inPython !== (classify(c) !== undefined)) throw new Error(`mismatch at U+${c.toString(16)}`);
    }
    expect(PYTHON_SNIPPET).toContain('for ch in text');
  });

  it('Python snippet Extended_Pictographic table matches \\p{Extended_Pictographic}', () => {
    const ranges = pythonTable('EXTENDED_PICTOGRAPHIC');
    expect(ranges.length).toBeGreaterThan(100);
    const re = /^\p{Extended_Pictographic}$/u;
    for (let c = 0; c <= 0x10ffff; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      const inPython = ranges.some(([lo, hi]) => c >= lo && c <= hi);
      if (inPython !== re.test(String.fromCodePoint(c))) throw new Error(`mismatch at U+${c.toString(16)}`);
    }
  });

  it.skipIf(!hasPython)('Python snippet output equals sanitize().clean when run with python', () => {
    const inputs = [
      'family 👨‍👩‍👧‍👦, flag 🏳️‍🌈, heart ❤️ and ❤️️ doubled, a\u200db, 😀\u200d',
      ...FIXTURES.map((f) => f.content),
      ...fc.sample(emojiMixedText, { numRuns: 300, seed: 42 }),
    ];
    const runner = `${PYTHON_SNIPPET}
import json, sys
data = json.loads(sys.stdin.read())
print(json.dumps([remove_hidden_characters(s) for s in data]))
`;
    // ASCII-only JSON (\uXXXX escapes, lone surrogates included) so the console code page doesn't matter.
    const asciiJson = JSON.stringify(inputs).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    const result = spawnSync('python', ['-c', runner], {
      input: asciiJson,
      encoding: 'utf8',
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    expect(result.stderr).toBe('');
    const outputs: string[] = JSON.parse(result.stdout);
    inputs.forEach((s, i) => expect(outputs[i], JSON.stringify(s)).toBe(sanitize(s).clean));
  });

  it('guardrails config is valid JSON with a tag-character denied topic, labelled as a second layer', () => {
    const config = JSON.parse(GUARDRAILS_CONFIG);
    const topic = config.topicPolicyConfig.topicsConfig[0];
    expect(topic.type).toBe('DENY');
    expect(topic.definition).toContain('U+E0000-U+E007F');
    expect(scan(topic.examples[0]).some((f: { type: string }) => f.type === 'tag')).toBe(true);
    expect(scan(GUARDRAILS_CONFIG)).toEqual([]);
    expect(GUARDRAILS_LABEL).toMatch(/second layer/i);
    expect(GUARDRAILS_LABEL).toMatch(/not a replacement for sanitizing/i);
  });
});

describe('diff', () => {
  it.each(FIXTURES.map((f) => [f.name, f.content] as const))('%s: reconstruct(clean, diff) gives back the original', (_n, content) => {
    const { clean, removed } = sanitize(content);
    const diff = buildDiff(content, removed);
    expect(reconstruct(clean, diff)).toBe(content);
    expect(diff.length).toBe(Array.from(content).length - Array.from(clean).length);
  });
});
