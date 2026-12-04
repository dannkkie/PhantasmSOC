import type { Finding } from '@phantasmsoc/scanner-core';
import { codePointsOf, revealText } from './reveal';

export type FindingsList = {
  render(text: string, findings: readonly Finding[]): void;
  setLit(index: number | null): void;
};

/**
 * "Reveal all" toggle plus a text list of every Finding, in scan order.
 * Focus or a tap on an entry lights that Finding in the Document_View.
 */
export function createFindingsList(
  button: HTMLButtonElement,
  list: HTMLUListElement,
  handlers: { onLight(index: number, source: 'focus' | 'click'): void; onToggle(open: boolean): void },
): FindingsList {
  const doc = list.ownerDocument;
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Findings');
  button.setAttribute('aria-controls', list.id);
  button.setAttribute('aria-expanded', 'false');
  list.hidden = true;

  // A native <button> fires click for pointer, Enter and Space.
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
    handlers.onToggle(open);
  });

  const lightFrom = (source: 'focus' | 'click') => (event: Event): void => {
    const item = event.target instanceof Element ? event.target.closest('li[data-finding-index]') : null;
    if (item) handlers.onLight(Number(item.getAttribute('data-finding-index')), source);
  };
  list.addEventListener('focusin', lightFrom('focus'));
  list.addEventListener('click', lightFrom('click'));

  let items: HTMLLIElement[] = [];

  return {
    render(text, findings) {
      const cps = codePointsOf(text);
      items = findings.map((finding, index) => {
        const li = doc.createElement('li');
        li.className = `finding severity--${finding.severity}`;
        li.tabIndex = 0;
        li.dataset.findingIndex = String(index);
        const meta = doc.createElement('span');
        meta.className = 'finding-meta';
        meta.textContent = `${finding.type} · ${finding.severity} · offsets ${finding.start}–${finding.end}`;
        const body = doc.createElement('span');
        body.className = 'finding-text';
        body.textContent = revealText(cps, finding);
        li.append(meta, body);
        return li;
      });
      if (items.length === 0) {
        const li = doc.createElement('li');
        li.className = 'finding finding--none';
        li.textContent = 'No findings: the scanner found no hidden characters.';
        list.replaceChildren(li);
      } else {
        list.replaceChildren(...items);
      }
    },
    setLit(index) {
      items.forEach((li, i) => {
        if (i === index) li.setAttribute('aria-current', 'true');
        else li.removeAttribute('aria-current');
      });
    },
  };
}