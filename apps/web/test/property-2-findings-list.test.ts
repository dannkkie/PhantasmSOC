// @vitest-environment jsdom
import { scan } from '@phantasmsoc/scanner-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createFindingsList } from '../src/findings-list';
import { revealText } from '../src/reveal';

// Property 2: Findings list matches scan() output.
// Validates: Requirements 3.4, 3.5, 3.8
const piece = fc.oneof(
  fc.stringOf(fc.constantFrom(...'abc e o .\n'.split('')), { maxLength: 12 }),
  fc.constantFrom('\u200b', '\u202e', '\ufe0f', '\u2066', '\uFEFF', '\ud800', 'еcho', 'bоо'),
  fc
    .stringOf(fc.constantFrom(...'BOO hi'.split('')), { minLength: 1, maxLength: 8 })
    .map((s) => Array.from(s, (c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')),
);
const documentText = fc.array(piece, { maxLength: 10 }).map((p) => p.join(''));

function setup() {
  document.body.innerHTML = '<button id="b">Reveal all</button><ul id="l"></ul>';
  const lit: number[] = [];
  const list = createFindingsList(
    document.getElementById('b') as HTMLButtonElement,
    document.getElementById('l') as HTMLUListElement,
    { onLight: (i) => lit.push(i), onToggle: () => {} },
  );
  return { list, ul: document.getElementById('l') as HTMLUListElement, button: document.getElementById('b')!, lit };
}

describe('Property 2: findings list matches scan()', () => {
  it('renders one entry per Finding, in order, with type, offsets, severity and revealed text', () => {
    const { list, ul } = setup();
    fc.assert(
      fc.property(documentText, (text) => {
        const findings = scan(text);
        list.render(text, findings);
        const items = [...ul.querySelectorAll('li')];
        if (findings.length === 0) {
          expect(items).toHaveLength(1);
          expect(items[0]!.textContent).toMatch(/no findings/i);
          return;
        }
        expect(items).toHaveLength(findings.length);
        findings.forEach((f, i) => {
          const li = items[i]!;
          expect(li.dataset.findingIndex).toBe(String(i));
          const t = li.textContent ?? '';
          expect(t).toContain(f.type);
          expect(t).toContain(f.severity);
          expect(t).toContain(`${f.start}–${f.end}`);
          expect(li.querySelector('.finding-text')!.textContent).toBe(revealText(text, f));
        });
      }),
      { numRuns: 100 },
    );
  });

  it('toggles aria-expanded and lights the focused entry', () => {
    const { list, ul, button, lit } = setup();
    const text = 'a\u200bb\u202ec';
    list.render(text, scan(text));
    expect(ul.getAttribute('role')).toBe('list');
    expect(ul.getAttribute('aria-label')).toBe('Findings');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(ul.hidden).toBe(true);
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(ul.hidden).toBe(false);
    (ul.querySelectorAll('li')[1] as HTMLLIElement).focus();
    expect(lit).toEqual([1]);
  });
});