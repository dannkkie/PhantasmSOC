import type { Finding } from '@phantasmsoc/scanner-core';
import { uvIntensity } from './haunting';
import { findingIndexesNearPointer, LENS_RADIUS_PX, lensStyle } from './lens';
import { codePointsOf, revealText } from './reveal';

export const HIDDEN_TYPES: ReadonlySet<Finding['type']> = new Set(['tag', 'zero-width', 'bidi', 'variation', 'surrogate']);

/** At most this many embers rise from one Marker, however long its run of removed characters. */
export const MAX_EMBERS_PER_MARKER = 48;
const EMBER_LIFETIME_MS = 2400;

export type DocumentView = {
  render(text: string, findings: readonly Finding[]): void;
  /** Light one Finding (or none). `scroll` brings its Marker into view: 'view' scrolls only the Document_View, 'page' also scrolls the page. */
  setLit(index: number | null, options?: { scroll?: false | 'view' | 'page' }): void;
  /**
   * Burn away the Markers of Findings the exorcism removed: one ember per removed
   * character rises from each Marker (only when motion is allowed), then the Marker
   * is gone. `remaining` (the re-scan Findings) sets the UV flood the table drains to.
   * The text and layout stay as loaded.
   */
  exorcise(indexes: readonly number[], remaining?: readonly Finding[]): void;
  /** Switch the UV lamp over the table on or off. Its brightness comes from the hidden-character Findings. */
  setLamp(on: boolean): void;
};

/** Small deterministic PRNG so ember paths are stable for a given Finding. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function prefersReducedMotion(doc: Document): boolean {
  return (
    doc.body.classList.contains('reduced-motion') ||
    (doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  );
}

/**
 * Renders the Document with a Marker per Finding and, for mouse and pen, a UV
 * Lens: a second copy of the text tinted UV and clipped to a circle at the
 * pointer, plus a glowing ring. Touch gets tap-to-light only, no drag Lens.
 * The Lens, the UV layer, Markers and reveal labels exist only when the
 * Document has Findings.
 */
export function createDocumentView(root: HTMLElement, onLight: (index: number) => void): DocumentView {
  const doc = root.ownerDocument;
  const empty = doc.createElement('p');
  empty.className = 'doc-empty';
  empty.textContent = 'The scanner found no hidden characters in this file.';
  empty.hidden = true;
  const body = doc.createElement('pre');
  body.className = 'doc-text';
  let uvLayer: HTMLElement | null = null;
  const lens = doc.createElement('div');
  lens.className = 'lens';
  lens.setAttribute('aria-hidden', 'true');
  lens.hidden = true;
  root.replaceChildren(empty, body, lens);
  // The lamp starts off: the table is dim until it is switched on.
  root.dataset.lamp = 'off';

  let markers: HTMLElement[] = [];
  let current: readonly Finding[] = [];
  let embers: HTMLElement | null = null;
  let emberTimer = 0;
  let revealed = new Set<number>();
  let exorcised = new Set<number>();
  let lit: number | null = null;
  let frame = 0;
  let pending: PointerEvent | null = null;

  /** Keep a reveal label inside the Document_View: shift it left when it would run past the right edge. */
  function clampLabel(mark: HTMLElement): void {
    const label = mark.querySelector<HTMLElement>('.reveal');
    if (!label) return;
    label.style.left = '0px';
    const box = root.getBoundingClientRect();
    const minLeft = box.left + root.clientLeft;
    const maxRight = minLeft + root.clientWidth;
    const r = label.getBoundingClientRect();
    if (r.right > maxRight) {
      const shift = Math.min(r.right - maxRight, Math.max(0, r.left - minLeft));
      label.style.left = `${-shift}px`;
    }
  }

  function setRevealed(next: Set<number>): void {
    for (const i of revealed) if (!next.has(i)) markers[i]?.classList.remove('is-revealed');
    for (const i of next) {
      if (revealed.has(i)) continue;
      const mark = markers[i];
      if (!mark) continue;
      clampLabel(mark);
      mark.classList.add('is-revealed');
    }
    revealed = next;
  }

  function hideLens(): void {
    lens.hidden = true;
    if (uvLayer) uvLayer.hidden = true;
    setRevealed(new Set());
  }

  function updateLens(event: PointerEvent): void {
    if (markers.length === 0 || !uvLayer) return;
    // Anchor = the Finding's start position on screen (left edge, mid-line).
    const anchors = markers.map((m, i) => {
      // An exorcised Finding is gone: park its anchor out of reach of the Lens.
      if (exorcised.has(i)) return { x: -1e9, y: -1e9 };
      const r = m.getBoundingClientRect();
      return { x: r.left, y: r.top + r.height / 2 };
    });
    const hits = findingIndexesNearPointer(anchors, { x: event.clientX, y: event.clientY }, LENS_RADIUS_PX);
    setRevealed(new Set(hits));

    const box = root.getBoundingClientRect();
    const local = {
      x: event.clientX - box.left - root.clientLeft + root.scrollLeft,
      y: event.clientY - box.top - root.clientTop + root.scrollTop,
    };
    for (const [k, v] of Object.entries(lensStyle(local, LENS_RADIUS_PX, hits.length))) lens.style.setProperty(k, v);
    lens.classList.toggle('has-hits', hits.length > 0);
    lens.hidden = false;

    const uvBox = uvLayer.getBoundingClientRect();
    uvLayer.style.clipPath = `circle(${LENS_RADIUS_PX}px at ${event.clientX - uvBox.left}px ${event.clientY - uvBox.top}px)`;
    uvLayer.hidden = false;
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
    if (!target || !root.contains(target)) return;
    onLight(Number(target.getAttribute('data-finding-index')));
  });

  function buildMarker(cps: readonly string[], finding: Finding, index: number): HTMLElement {
    const mark = doc.createElement('mark');
    mark.className = `marker marker--${finding.type} severity--${finding.severity}`;
    mark.dataset.findingIndex = String(index);
    mark.title = `${finding.type} finding, ${finding.severity}`;
    if (HIDDEN_TYPES.has(finding.type)) {
      // Hidden code points are not rendered; a glowing pip marks where they sit.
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
    kind.textContent = `${finding.type} · ${finding.severity}`;
    const text = doc.createElement('span');
    text.className = 'reveal-text';
    text.textContent = revealText(cps, finding);
    label.append(kind, text);
    mark.append(label);
    return mark;
  }

  function clearEmbers(): void {
    doc.defaultView?.clearTimeout(emberTimer);
    emberTimer = 0;
    embers?.remove();
    embers = null;
  }

  /** One ember per removed character of each burned Finding, rising from its Marker. */
  function spawnEmbers(indexes: readonly number[]): void {
    const win = doc.defaultView;
    if (!win || prefersReducedMotion(doc)) return;
    clearEmbers();
    const layer = doc.createElement('div');
    layer.className = 'embers';
    layer.setAttribute('aria-hidden', 'true');
    const box = root.getBoundingClientRect();
    for (const i of indexes) {
      const finding = current[i];
      const mark = markers[i];
      if (!finding || !mark) continue;
      const anchor = (mark.querySelector('.pip') ?? mark).getBoundingClientRect();
      const x = anchor.left + anchor.width / 2 - box.left - root.clientLeft + root.scrollLeft;
      const y = anchor.top + anchor.height / 2 - box.top - root.clientTop + root.scrollTop;
      const count = Math.min(MAX_EMBERS_PER_MARKER, Math.max(1, finding.end - finding.start));
      const rand = seeded(finding.start * 31 + finding.end);
      for (let k = 0; k < count; k++) {
        const ember = doc.createElement('span');
        ember.className = 'ember';
        ember.dataset.findingIndex = String(i);
        ember.style.left = `${x + (rand() - 0.5) * 8}px`;
        ember.style.top = `${y + (rand() - 0.5) * 6}px`;
        ember.style.setProperty('--dx', `${((rand() - 0.5) * 44).toFixed(1)}px`);
        ember.style.setProperty('--rise', `${(44 + rand() * 80).toFixed(1)}px`);
        ember.style.setProperty('--size', `${(3 + rand() * 4).toFixed(1)}px`);
        ember.style.setProperty('--delay', `${Math.round((k / count) * 520 + rand() * 120)}ms`);
        ember.style.setProperty('--dur', `${Math.round(850 + rand() * 650)}ms`);
        layer.append(ember);
      }
    }
    if (!layer.childElementCount) return;
    root.append(layer);
    embers = layer;
    emberTimer = win.setTimeout(clearEmbers, EMBER_LIFETIME_MS);
  }

  return {
    setLamp(on) {
      root.classList.toggle('lamp-on', on);
      root.dataset.lamp = on ? 'on' : 'off';
    },
    render(text, findings) {
      const cps = codePointsOf(text);
      const frag = doc.createDocumentFragment();
      clearEmbers();
      current = findings;
      root.classList.remove('is-draining');
      root.style.setProperty('--uv-flood', String(uvIntensity(findings)));
      markers = [];
      revealed = new Set();
      exorcised = new Set();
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

      uvLayer?.remove();
      uvLayer = null;
      if (findings.length > 0) {
        uvLayer = body.cloneNode(true) as HTMLElement;
        uvLayer.className = 'doc-text uv-layer';
        uvLayer.setAttribute('aria-hidden', 'true');
        uvLayer.hidden = true;
        body.after(uvLayer);
      }
      // Reserve room for reveal labels above line 1 only when a Finding sits on line 1.
      const firstBreak = cps.indexOf('\n');
      const onFirstLine = findings.length > 0 && (firstBreak === -1 || (findings[0]?.start ?? 0) <= firstBreak);
      root.style.setProperty('--pad-top', onFirstLine ? '3rem' : '1rem');
      empty.hidden = findings.length > 0;
      root.classList.toggle('has-findings', findings.length > 0);
      hideLens();
    },
    exorcise(indexes, remaining) {
      spawnEmbers(indexes.filter((i) => markers[i] && !exorcised.has(i)));
      if (remaining) {
        // The UV glow drains to what the re-scan still finds (nothing, for a clean exorcism).
        root.classList.add('is-draining');
        root.style.setProperty('--uv-flood', String(uvIntensity(remaining)));
      }
      for (const i of indexes) {
        if (!markers[i]) continue;
        exorcised.add(i);
        markers[i].classList.add('is-exorcised');
        uvLayer?.querySelector(`[data-finding-index="${i}"]`)?.classList.add('is-exorcised');
      }
      setRevealed(new Set([...revealed].filter((i) => !exorcised.has(i))));
    },
    setLit(index, options = {}) {
      if (lit !== null) markers[lit]?.classList.remove('is-lit');
      lit = index !== null && markers[index] ? index : null;
      if (lit === null) return;
      const mark = markers[lit];
      mark?.classList.add('is-lit');
      if (mark) clampLabel(mark);
      const behavior = prefersReducedMotion(doc) ? 'auto' : 'smooth';
      if (options.scroll === 'page' && mark && typeof mark.scrollIntoView === 'function') {
        mark.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
      } else if (options.scroll === 'view' && mark && typeof root.scrollBy === 'function') {
        // Scroll only the Document_View, leaving room above the marker for its label.
        const box = root.getBoundingClientRect();
        const r = mark.getBoundingClientRect();
        const topEdge = box.top + root.clientTop + 48;
        const bottomEdge = box.top + root.clientTop + root.clientHeight;
        const dy = r.top < topEdge ? r.top - topEdge : r.bottom > bottomEdge ? r.bottom - bottomEdge + 8 : 0;
        const leftEdge = box.left + root.clientLeft;
        const rightEdge = leftEdge + root.clientWidth;
        const dx = r.left < leftEdge ? r.left - leftEdge : r.right > rightEdge ? r.right - rightEdge + 8 : 0;
        if (dx !== 0 || dy !== 0) root.scrollBy({ top: dy, left: dx, behavior });
      }
    },
  };
}