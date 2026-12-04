// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { CopyResult } from '../src/clipboard';
import { createExorcismPanel } from '../src/exorcism-panel';
import { FIXTURES } from '../src/fixtures';
import { findingsSummary, hauntingStatus, vignetteStrength } from '../src/haunting';
import { runExorcism, setDocument } from '../src/state';

function setup(copyResult: CopyResult = 'copied') {
  document.body.innerHTML = '<div id="o"></div><div id="r"></div>';
  const output = document.getElementById('o')!;
  const panel = createExorcismPanel(output, document.getElementById('r')!, async (_t, cb) => cb(copyResult));
  return { panel, output };
}
const fixture = (name: string): string => FIXTURES.find((f) => f.name === name)!.content;

describe('exorcism panel', () => {
  it('shows the diff, the sanitized file and a zero-findings re-scan for the poisoned steering file', () => {
    const { panel, output } = setup();
    const text = fixture('poisoned-steering.md');
    const result = runExorcism(text);
    panel.show(result, text, 'poisoned-steering.md');
    expect(output.querySelector('.rescan')!.textContent).toContain('zero hidden-character findings remain');
    expect(output.textContent).toContain('Removed 40 hidden characters');
    expect(output.textContent).toContain('U+E0041 @284');
    expect(output.querySelector('.copy-block pre')!.textContent).toBe(result.clean);
    expect(output.textContent).toContain('Download poisoned-steering.md');
  });

  it('says nothing was removed for a clean file', () => {
    const { panel, output } = setup();
    const text = fixture('clean-control.md');
    panel.show(runExorcism(text), text, 'clean-control.md');
    expect(output.textContent).toContain('Nothing was removed.');
    expect(output.textContent).toContain('zero hidden-character findings remain');
  });

  it('labels remaining lookalike letters as not clean', () => {
    const { panel, output } = setup();
    const text = fixture('homoglyph-config.md');
    panel.show(runExorcism(text), text, 'homoglyph-config.md');
    expect(output.textContent).toMatch(/not clean/i);
  });

  it('keeps the text visible when copy fails, and clears on Document change', async () => {
    const { panel, output } = setup('failed');
    const text = fixture('poisoned-skill.md');
    panel.show(runExorcism(text), text, 'poisoned-skill.md');
    (output.querySelector('.copy-block button') as HTMLButtonElement).click();
    await Promise.resolve();
    expect(output.querySelector('.copy-status')!.textContent).toMatch(/copy failed/i);
    expect(output.querySelector('.copy-block pre')!.textContent).not.toBe('');
    panel.clear();
    expect(output.childElementCount).toBe(0);
    expect(output.hidden).toBe(true);
  });
});

describe('haunting status and vignette', () => {
  it('derive only from findings', () => {
    const steering = setDocument(fixture('poisoned-steering.md')).findings;
    expect(hauntingStatus(steering)).toEqual({ text: '1 HAUNTING DETECTED · CRITICAL', level: 'critical' });
    expect(vignetteStrength(steering)).toBeGreaterThan(0);
    expect(hauntingStatus([])).toEqual({ text: 'NO HAUNTINGS DETECTED · CLEAN', level: 'clean' });
    expect(vignetteStrength([])).toBe(0);
    const warnOnly = setDocument(fixture('zero-width-readme.md')).findings;
    expect(hauntingStatus(warnOnly).level).toBe('warn');
    expect(vignetteStrength(warnOnly)).toBe(0);
  });

  it('findings summary counts hidden instructions, hidden characters and lookalike letters separately', () => {
    const summary = (name: string) => findingsSummary(setDocument(fixture(name)).findings).text;
    expect(summary('poisoned-steering.md')).toBe('1 hidden instruction · critical');
    expect(summary('zero-width-readme.md')).toBe('3 hidden characters · warn');
    expect(summary('bidi-override.md')).toBe('2 hidden characters · critical');
    expect(summary('homoglyph-config.md')).toBe('2 lookalike letters · warn');
    expect(summary('clean-control.md')).toBe('No hidden instructions');
    const mixed = setDocument('t\u{E0041}\u{E0042} a\u200bb е' + 'cho').findings;
    expect(findingsSummary(mixed).text).toBe('1 hidden instruction · 1 hidden character · 1 lookalike letter · critical');
  });
});