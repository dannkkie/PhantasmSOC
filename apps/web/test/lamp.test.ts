// @vitest-environment jsdom
import { scan } from '@phantasmsoc/scanner-core';
import { afterEach, describe, expect, it } from 'vitest';
import { createDocumentView, MAX_EMBERS_PER_MARKER } from '../src/document-view';
import { createFindingsList, exhibitNumber } from '../src/findings-list';
import { FIXTURES } from '../src/fixtures';
import { uvIntensity } from '../src/haunting';
import { runExorcism } from '../src/state';

const fixture = (name: string) => FIXTURES.find((f) => f.name === name)!.content;

function mount(text: string) {
  document.body.innerHTML = '<div id="v"></div>';
  const root = document.getElementById('v')!;
  const view = createDocumentView(root, () => {});
  const findings = scan(text);
  view.render(text, findings);
  return { root, view, findings };
}

afterEach(() => document.body.classList.remove('reduced-motion'));

describe('UV lamp', () => {
  it('intensity comes from hidden-character Findings only and grows with their count', () => {
    expect(uvIntensity([])).toBe(0);
    expect(uvIntensity(scan(fixture('clean-control.md')))).toBe(0);
    expect(uvIntensity(scan('p\u0430ypal'))).toBe(0); // homoglyph only: nothing hidden
    const one = uvIntensity(scan('a\u200bb'));
    const three = uvIntensity(scan('a\u200bb c\u200bd e\u200bf'));
    expect(one).toBeGreaterThan(0);
    expect(three).toBeGreaterThan(one);
    expect(uvIntensity(scan('x\u200b '.repeat(20)))).toBe(1);
  });

  it('starts off, switches on, and sets the flood from the loaded Findings', () => {
    const { root, view } = mount(fixture('poisoned-steering.md'));
    expect(root.dataset.lamp).toBe('off');
    expect(root.classList.contains('lamp-on')).toBe(false);
    expect(Number(root.style.getPropertyValue('--uv-flood'))).toBeGreaterThan(0);
    view.setLamp(true);
    expect(root.dataset.lamp).toBe('on');
    expect(root.classList.contains('lamp-on')).toBe(true);
    view.render('clean text', []);
    expect(root.style.getPropertyValue('--uv-flood')).toBe('0');
  });
});

describe('exorcism burn', () => {
  it('raises one ember per removed character, capped per Marker, and drains the flood', () => {
    const text = fixture('poisoned-steering.md');
    const { root, view, findings } = mount(text);
    view.setLamp(true);
    const removed = findings[0]!.end - findings[0]!.start;
    view.exorcise([0], runExorcism(text).rescanFindings);
    expect(root.querySelectorAll('.embers .ember')).toHaveLength(Math.min(removed, MAX_EMBERS_PER_MARKER));
    expect(root.querySelector('.embers')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.style.getPropertyValue('--uv-flood')).toBe('0');
    expect(root.classList.contains('is-draining')).toBe(true);
    // A new document clears the embers and the draining state.
    view.render(text, findings);
    expect(root.querySelector('.embers')).toBeNull();
    expect(root.classList.contains('is-draining')).toBe(false);
  });

  it('spawns no embers under reduced motion; the Marker is still exorcised at once', () => {
    document.body.classList.add('reduced-motion');
    const text = fixture('poisoned-steering.md');
    const { root, view } = mount(text);
    view.exorcise([0], runExorcism(text).rescanFindings);
    expect(root.querySelector('.embers')).toBeNull();
    expect(root.querySelector('.doc-text:not(.uv-layer) mark')!.classList).toContain('is-exorcised');
  });
});

describe('evidence tags', () => {
  it('numbers each Finding as an exhibit and stamps its severity', () => {
    document.body.innerHTML = '<button id="b"></button><ul id="l"></ul>';
    const list = createFindingsList(document.getElementById('b') as HTMLButtonElement, document.getElementById('l') as HTMLUListElement, {
      onLight: () => {},
      onToggle: () => {},
    });
    const text = 'a\u200bb\u202ec';
    const findings = scan(text);
    list.render(text, findings);
    const tags = [...document.querySelectorAll('#l li')];
    expect(exhibitNumber(0)).toBe('EXHIBIT 001');
    tags.forEach((li, i) => {
      expect(li.classList).toContain('evidence-tag');
      expect(li.querySelector('.tag-exhibit')!.textContent).toBe(exhibitNumber(i));
      expect(li.querySelector('.stamp')!.textContent).toBe(findings[i]!.severity);
    });
  });
});
