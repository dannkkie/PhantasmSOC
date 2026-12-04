import { sanitize, scan } from '@phantasmsoc/scanner-core';
import { describe, expect, it } from 'vitest';
import { classify } from '../../../packages/scanner-core/src/ranges';
import { buildDiff, reconstruct } from '../src/diff';
import { FIXTURES } from '../src/fixtures';
import { GUARDRAILS_CONFIG, GUARDRAILS_LABEL } from '../src/guardrails';
import { PYTHON_SNIPPET, TS_SNIPPET } from '../src/snippets';

function loadTsSnippet(): { removeHiddenCharacters(t: string): string; isHidden(cp: number): boolean } {
  const js = TS_SNIPPET.replace(/export /g, '')
    .replace(/\): (string|boolean) \{/g, ') {')
    .replace(/\((\w+): (string|number)\)/g, '($1)')
    .replace(/\)!/g, ')');
  return new Function(`${js}\nreturn { removeHiddenCharacters, isHidden };`)();
}

function pythonRanges(): [number, number][] {
  return [...PYTHON_SNIPPET.matchAll(/\(0x([0-9A-F]+), 0x([0-9A-F]+)\)/g)].map((m) => [parseInt(m[1]!, 16), parseInt(m[2]!, 16)]);
}

describe('sanitizer snippets', () => {
  it('TypeScript snippet flags exactly the code points the scanner treats as hidden', () => {
    const { isHidden } = loadTsSnippet();
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (isHidden(cp) !== (classify(cp) !== undefined)) throw new Error(`mismatch at U+${cp.toString(16)}`);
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
      ...FIXTURES.map((f) => f.content),
    ];
    for (const s of samples) expect(removeHiddenCharacters(s)).toBe(sanitize(s).clean);
  });

  it('Python snippet lists the same ranges as the scanner', () => {
    const ranges = pythonRanges();
    expect(ranges.length).toBeGreaterThan(0);
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      const inPython = ranges.some(([lo, hi]) => cp >= lo && cp <= hi);
      if (inPython !== (classify(cp) !== undefined)) throw new Error(`mismatch at U+${cp.toString(16)}`);
    }
    expect(PYTHON_SNIPPET).toContain('for ch in text');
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