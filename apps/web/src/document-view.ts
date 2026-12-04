import type { Finding } from '@phantasmsoc/scanner-core';
import { findingIndexesNearPointer, LENS_RADIUS_PX, lensStyle, type CharPosition } from './lens';
import { codePointsOf, revealText } from './reveal';

const HIDDEN_TYPES = new Set<Finding['type']>(['tag', 'zero-width', 'bidi', 'variation', 'surrogate']);

export type DocumentView = {
  render(text: string, findings: readonly Finding[]): void;
  setLit(index: number | null): void;
};

/**
 * Renders the Document with a Marker per Finding and a pointer-following UV
 * Lens for mouse and pen. Touch gets tap-to-light only, no drag Lens.
 * Every Marker, reveal label and the Lens exist only because of a Finding.
 */
export function createDocumentView(root: HTMLElement, onLight: (index: number) => void): DocumentView {
  const doc = root.ownerDocument;
  const body = doc.createElement('pre');
  body.className = 'doc-text';
  const lens = doc.createElement('div');
  lens.className = 'lens';
  lens.setAttribute('aria-hidden', 'true');
  lens.hidden = true;
  const empty = doc.createElement('p');
  empty.className = 'doc-empty';
  empty.textContent = 'The scanner found no hidden characters in this file.';
  empty.hidden = true;
  root.replaceChildren(empty, body, lens);

  let markers: HTMLElement[] = [];
  let revealed = new Set<number>();
  let lit: number | null = null;
  let frame = 0;
  let pending: PointerEvent | null = null;

  function setRevealed(next: Set<number>): void {
    for (const i of revealed) if (!next.has(i)) markers[i]?.classList.remove('is-revealed');
    for (const i of next) if (!revealed.has(i)) markers[i]?.classList.add('is-revealed');
    revealed = next;
  }

  function hideLens(): void {
    lens.hidden = true;
    setRevealed(new Set());
  }

  function updateLens(event: PointerEvent): void {
    if (markers.length === 0) return;
    const box = root.getBoundingClientRect();
    const pointer: CharPosition = { x: event.clientX, y: event.clientY };
    // Anchor = the Finding's start position on screen (left edge, mid-line).
    const anchors = markers.map((m) => {
      const r = m.getBoundingClientRect();
      return { x: r.left, y: r.top + r.height / 2 };
    });
    const hits = findingIndexesNearPointer(anchors, pointer, LENS_RADIUS_PX);
    setRevealed(new Set(hits));
    const local = {
      x: event.clientX - box.left + root.scrollLeft,
      y: event.clientY - box.top + root.scrollTop,
    };
    const style = lensStyle(local, LENS_RADIUS_PX, hits.length);
    for (const [k, v] of Object.entries(style)) lens.style.setProperty(k, v);
    lens.classList.toggle('has-hits', hits.length > 0);
    lens.hidden = false;
  }

  root.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    pending = event;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (pending) updateLens(pending);
    });
  });
  root.addEventListener('pointerleave', () => {
    pending = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    hideLens();
  });
  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-finding-index]') : null;
    if (!target) return;
    onLight(Number(target.getAttribute('data-finding-index')));
  });

  function buildMarker(cps: readonly string[], finding: Finding, index: number): HTMLElement {
    const mark = doc.createElement('mark');
    mark.className = `marker marker--${finding.type} severity--${finding.severity}`;
    mark.dataset.findingIndex = String(index);
    mark.title = `${finding.type} finding, ${finding.severity}`;
    if (HIDDEN_TYPES.has(finding.type)) {
      // Hidden code points are not rendered; a pip marks where they sit.
      const pip = doc.createElement('span');
      pip.className = 'pip';
      pip.setAttribute('aria-hidden', 'true');
      mark.append(pip);
    } else {
      mark.append(cps.slice(finding.start, finding.end).join(''));
    }
    const label = doc.createElement('span');
    label.className = 'reveal';
    label.setAttribute('aria-hidden', 'true');
    const kind = doc.createElement('span');
    kind.className = 'reveal-kind';
    kind.textContent = finding.type;
    const text = doc.createElement('span');
    text.className = 'reveal-text';
    text.textContent = revealText(cps, finding);
    label.append(kind, text);
    mark.append(label);
    return mark;
  }

  return {
    render(text, findings) {
      const cps = codePointsOf(text);
      const frag = doc.createDocumentFragment();
      markers = [];
      revealed = new Set();
      lit = null;
      let cursor = 0;
      findings.forEach((finding, index) => {
        if (finding.start > cursor) frag.append(cps.slice(cursor, finding.start).join(''));
        const mark = buildMarker(cps, finding, index);
        markers.push(mark);
        frag.append(mark);
        cursor = Math.max(cursor, finding.end);
      });
      if (cursor < cps.length) frag.append(cps.slice(cursor).join(''));
      body.replaceChildren(frag);
      empty.hidden = findings.length > 0;
      root.classList.toggle('has-findings', findings.length > 0);
      hideLens();
    },
    setLit(index) {
      if (lit !== null) markers[lit]?.classList.remove('is-lit');
      lit = index !== null && markers[index] ? index : null;
      if (lit !== null) markers[lit]?.classList.add('is-lit');
    },
  };
}