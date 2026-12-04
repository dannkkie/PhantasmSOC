import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scan } from '../src/index';

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures');
const suffix = '.expected.json';
const files = readdirSync(fixturesDir);
const stems = files.filter((f) => f.endsWith(suffix)).map((f) => f.slice(0, -suffix.length));

describe('fixtures', () => {
  it('includes the expected fixtures', () => {
    expect(stems.sort()).toEqual(
      [
        'bidi-override',
        'clean-control',
        'homoglyph-config',
        'poisoned-mcp-tool',
        'poisoned-skill',
        'poisoned-steering',
        'poisoned-tool-call',
        'zero-width-readme',
      ].sort(),
    );
  });

  it.each(stems)('%s matches its expected.json', (stem) => {
    const matches = files.filter((f) => !f.endsWith(suffix) && parse(f).name === stem);
    expect(matches, `exactly one fixture named ${stem}`).toHaveLength(1);
    const text = readFileSync(join(fixturesDir, matches[0]!), 'utf8');
    const expected = JSON.parse(readFileSync(join(fixturesDir, stem + suffix), 'utf8'));
    expect(scan(text)).toEqual(expected);
  });
});
