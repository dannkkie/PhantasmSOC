import type { Finding } from '@phantasmsoc/scanner-core';

export const LENS_RADIUS_PX = 140;

/** CSS px, relative to the Document_View (or any shared origin). */
export type CharPosition = { x: number; y: number };

/** Fixed monospace metrics: width of one code point and height of one line. */
export type GlyphMetrics = { charWidth: number; lineHeight: number };

/** One position per code point (top-left of its cell), in document order. `\n` starts a new line. */
export function layoutCodePoints(text: string, metrics: GlyphMetrics): CharPosition[] {
  const positions: CharPosition[] = [];
  let col = 0;
  let row = 0;
  for (const ch of text) {
    positions.push({ x: col * metrics.charWidth, y: row * metrics.lineHeight });
    if (ch === '\n') {
      row += 1;
      col = 0;
    } else {
      col += 1;
    }
  }
  return positions;
}

function within(a: CharPosition, b: CharPosition, radius: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy <= radius * radius;
}

/** Indexes of the anchors (one per Finding) within `radius` px of the pointer. */
export function findingIndexesNearPointer(
  anchors: readonly CharPosition[],
  pointer: CharPosition,
  radius: number = LENS_RADIUS_PX,
): number[] {
  const hits: number[] = [];
  anchors.forEach((anchor, i) => {
    if (within(anchor, pointer, radius)) hits.push(i);
  });
  return hits;
}

/** Findings whose start position is within `radius` px of the pointer. Empty for no Findings. */
export function findingsNearPointer(
  positions: readonly CharPosition[],
  findings: readonly Finding[],
  pointer: CharPosition,
  radius: number = LENS_RADIUS_PX,
): Finding[] {
  return findings.filter((f) => {
    const anchor = positions[f.start];
    return anchor !== undefined && within(anchor, pointer, radius);
  });
}

/** Inline style for the Lens: a UV radial glow centred on the pointer. `hits` brightens it. */
export function lensStyle(pointer: CharPosition, radius: number, hits: number): Record<string, string> {
  return {
    left: `${pointer.x - radius}px`,
    top: `${pointer.y - radius}px`,
    width: `${radius * 2}px`,
    height: `${radius * 2}px`,
    '--lens-hits': String(hits),
  };
}