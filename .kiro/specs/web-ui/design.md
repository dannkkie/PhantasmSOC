# Design Document

## Overview

The Web_UI is a single static HTML page built with Vite and plain TypeScript (no UI framework), living in `apps/web`. It renders a Document (loaded from a bundled Fixture, a paste, or an upload), scans it with `scan` from `@phantasmsoc/scanner-core`, and renders the result as:

- A **Document_View** with Markers at Finding positions and a pointer-following UV **Lens** that reveals decoded hidden text.
- A **Findings_List** behind a "Reveal all" toggle, for keyboard and screen-reader users.
- An **Exorcism_Panel** that calls `sanitize`, shows a diff, re-scans the cleaned text, and offers copy/download, TypeScript/Python snippets, and a Bedrock Guardrails config.

All scanning and sanitizing logic is delegated to `@phantasmsoc/scanner-core`; the Web_UI owns only rendering, input handling, and DOM state. No network calls are made with Document content (fixtures are inlined at build time via Vite `?raw` imports, so even fixture loading is network-free at runtime).

## Architecture

```
apps/web/src/
  main.ts                 entry point: wires DOM, state, and event listeners
  state.ts                AppState type + pure reducer-style update functions
  document-view.ts         renders Document text + Markers; owns Lens pointer math
  lens.ts                  pure geometry: code-point offset -> pixel position, containment
  findings-list.ts         renders the Findings_List and Reveal_All_Control
  reveal.ts                pure "what text to show" logic for a Finding (decoded vs fallback)
  fixtures.ts              `?raw` imports of bundled fixtures, exposed as a typed list
  inputs.ts                Paste_Input / Upload_Input wiring, Supported_Extension check
  exorcism-panel.ts        renders Sanitized_File, Diff_View, Rescan_Result, controls
  diff.ts                  pure: build Diff_View entries from `sanitize`'s `removed`
  snippets.ts              TS/Python snippet source as template strings + generator fns
  guardrails.ts            Bedrock Guardrails config as a template string
  clipboard.ts             copy-to-clipboard helper with success/failure callback
  download.ts              save-as-file helper preserving name/extension
  reduced-motion.ts        matchMedia('(prefers-reduced-motion: reduce)') wiring
  styles.css               dark theme, UV_Glow #B829FF, layout, focus indicators
```

Each `*.ts` module other than `main.ts` exposes pure functions wherever the requirement is about *what* to compute (geometry, reveal text, diff entries, snippet bodies) so those functions are directly property-testable without a DOM. DOM wiring (`main.ts`, `document-view.ts`, `findings-list.ts`, `exorcism-panel.ts`, `inputs.ts`) calls these pure functions and is covered by targeted example tests (jsdom via vitest).

### Data flow

```
Fixture_Picker / Paste_Input / Upload_Input
        │  (sets Document text)
        ▼
  scan(Document)  ──────────────► Findings: Finding[]
        │                                │
        ▼                                ▼
  Document_View (Markers, Lens)    Findings_List (Reveal_All_Control)
        │
        ▼ (user runs exorcism)
  sanitize(Document) ───► { clean, removed }
        │                        │
        ▼                        ▼
  scan(clean) ──► Rescan_Result   Diff_View (from `removed`)
        │
        ▼
  Exorcism_Panel (Sanitized_File, copy, download, snippets, guardrails)
```

## Components and Interfaces

### State (`state.ts`)

```ts
export type InputMode = 'fixture' | 'paste' | 'upload';

export type AppState = {
  documentText: string;
  findings: Finding[];              // scan(documentText), ascending by start
  litFindingIndex: number | null;   // index into `findings`, or null
  revealAllOpen: boolean;
  exorcism: ExorcismResult | null;  // null until run, cleared on Document change
  inputMessage: string | null;      // unsupported-extension / read-failure message
};

export type ExorcismResult = {
  clean: string;
  removed: Finding[];          // sanitize(documentText).removed
  rescanFindings: Finding[];   // scan(clean)
};

export function setDocument(text: string): { findings: Finding[] };
export function runExorcism(documentText: string): ExorcismResult;
```

`setDocument` and `runExorcism` are pure wrappers around `scan`/`sanitize` plus the "on Document change, clear exorcism" rule (Requirement 5.11): `main.ts` calls `setDocument` whenever any input source changes the Document, and always nulls out `exorcism` in the same state update.

### Lens geometry (`lens.ts`)

Pure, DOM-free so it is directly property-testable (addresses "layer offset mapping by code point"):

```ts
export const LENS_RADIUS_PX = 140;

export type CharPosition = { x: number; y: number }; // CSS px, relative to Document_View

/** One pixel position per code point in `text`, in document order. */
export function layoutCodePoints(text: string, metrics: GlyphMetrics): CharPosition[];

/** Findings whose Finding.start position is within `radius` px of `pointer`. */
export function findingsNearPointer(
  positions: CharPosition[],
  findings: Finding[],
  pointer: CharPosition,
  radius: number
): Finding[];

/** CSS for the Lens glow element: a radial-gradient mask centred on the pointer. */
export function lensStyle(pointer: CharPosition, radius: number): Partial<CSSStyleDeclaration>;
```

`GlyphMetrics` (character width/line height) is measured once from the monospace font via a hidden probe element; `layoutCodePoints` itself is a pure arithmetic function of `text` and `metrics`, so tests supply a fixed, deterministic metrics object instead of touching layout. This is how the "second text layer" lens is implemented: `Document_View` renders the plain Document text in a base layer, and an absolutely-positioned overlay layer renders only the revealed characters (Lit_Finding text), clipped to a CSS `radial-gradient` mask positioned at the pointer (or, for Lit_Finding set via tap/keyboard, always visible for that one Finding regardless of mask).

### Reveal text (`reveal.ts`)

```ts
/** What to show for a Finding when it is revealed: decoded text, or a
 *  "{type} U+XXXX[ U+YYYY...]" fallback built from the Document's code points
 *  in [finding.start, finding.end). Pure. */
export function revealText(documentText: string, finding: Finding): string;
```

### Document_View (`document-view.ts`)

- Renders each code point of `documentText`; wraps the code points covered by each Finding in a `<mark>` (Marker) carrying `data-finding-index`.
- Mouse/pen `pointermove` (checked via `event.pointerType`): recomputes `layoutCodePoints`/`findingsNearPointer`, updates the overlay layer and `lensStyle`.
- `pointerleave`: removes Lens element; overlay layer shows only `litFindingIndex`'s text (Requirement 2.5).
- Touch tap on a Marker, or `touchstart`/click when `pointerType === 'touch'`: sets `litFindingIndex` to that Marker's index (Requirement 2.6), never attaches drag handlers for touch (Requirement 2.8).
- Zero Findings: renders a "no hidden characters found" message instead of the Document_View chrome, no Marker/Lens/overlay elements (Requirement 2.9).
- Every DOM node carrying a glow/flicker/reveal class is created only while iterating `findings`, so Requirement 2.10 (no orphan effects) is structural by construction; the property test still checks this by scanning rendered output for effect classes without a matching Finding id.

### Findings_List (`findings-list.ts`)

- `Reveal_All_Control`: a `<button aria-expanded>` labelled "Reveal all"; toggles `revealAllOpen`.
- `Findings_List`: `<ul role="list" aria-label="Findings">`, one `<li>` per Finding, text built from `type`, `start`, `end`, `severity`, and `revealText(documentText, finding)`; rendered in the order `findings` is already sorted (ascending `start`, per `scan`'s contract) — the renderer does not re-sort, so the property test asserts the renderer preserves `findings` order and that order is non-decreasing.
- `tabindex="0"` per `<li>`; `focus` handler sets `litFindingIndex` (Requirement 3.6), shared with the tap handlers in `document-view.ts` via one `setLitFinding(index)` function in `state.ts` (this is the merged "activation" property from the prework reflection).
- Zero Findings: list has exactly one `<li>` reading "No findings" (Requirement 3.8).

### Inputs (`inputs.ts`, `fixtures.ts`)

```ts
// fixtures.ts
import poisonedSteering from '../../../fixtures/poisoned-steering.md?raw';
// ...six or more such imports
export const FIXTURES: { name: string; content: string }[] = [ /* ... */ ];
```

```ts
// inputs.ts
export const SUPPORTED_EXTENSIONS = ['.md', '.txt', '.json', '.html'] as const;

export function hasSupportedExtension(fileName: string): boolean;
export function unsupportedExtensionMessage(): string;
export function readFailureMessage(fileName: string): string;
```

- Fixture_Picker `<select>` populated from `FIXTURES`; `change` calls `setDocument(fixture.content)`.
- Paste_Input `<textarea>`; `input` calls `setDocument(textarea.value)` directly — no `.trim()`/`.normalize()` anywhere in this path (Requirement 1.9).
- Upload_Input `<input type="file">`; on `change`, checks `hasSupportedExtension`; if unsupported, sets `inputMessage` and returns without touching `documentText` (Requirement 1.6). Otherwise calls `FileReader.readAsText`; `onload` calls `setDocument(reader.result)`; `onerror` sets `readFailureMessage(file.name)` and leaves `documentText` untouched (Requirement 1.7).
- No code path in `inputs.ts`, `fixtures.ts`, or elsewhere calls `fetch`/`XMLHttpRequest`/`WebSocket` with Document content; enforced by an integration test that spies on `globalThis.fetch` across all three input flows and asserts zero calls (Requirement 1.8 — classified INTEGRATION in prework, not PBT, since the behavior does not vary with input).

### Exorcism_Panel (`exorcism-panel.ts`, `diff.ts`)

```ts
// diff.ts
export type DiffEntry = { codePoint: number; type: Finding['type']; offset: number };

/** One entry per removed code point, derived from sanitize's `removed` Findings
 *  and the original text (to recover each individual code point in a span). */
export function buildDiff(documentText: string, removed: Finding[]): DiffEntry[];

/** Reinserting every DiffEntry's code point at its `offset` into `clean`
 *  reconstructs `documentText` exactly. Used by the round-trip property. */
export function reconstruct(clean: string, diff: DiffEntry[]): string;
```

- "Run exorcism" button calls `runExorcism(documentText)` (defined in `state.ts`, wraps `sanitize` + `scan`), stores the `ExorcismResult`.
- Sanitized_File shown in a `<pre>`/read-only textarea with copy and download controls.
- Diff_View rendered from `buildDiff(documentText, result.removed)`.
- Rescan_Result: if `rescanFindings` has zero entries of the hidden-character types (`'tag'|'zero-width'|'bidi'|'variation'|'surrogate'`), show the "zero hidden-character Findings remain" confirmation (Requirement 5.5); otherwise list remaining Findings and label "not clean" (Requirement 5.6) — in practice only `'homoglyph'` findings can remain, since `sanitize` removes every other type.
- Zero-Findings Document: Exorcism_Panel still runs (`removed = []`, `clean === documentText`), shows "nothing was removed" and a zero-Finding Rescan_Result (Requirement 5.10), covered as the empty-input case of the same properties/tests as the general run.
- Document change (any `setDocument` call) sets `exorcism: null` in the same state update (Requirement 5.11).
- Copy controls (Sanitized_File, each Snippet, Guardrails_Config) all go through one shared `copyText(text, onResult)` in `clipboard.ts` (prework's merged copy-handler property), which calls `navigator.clipboard.writeText` and reports success/failure; failure keeps the source text visible and shows a "copy failed" message (Requirements 5.7, 5.8, 6.2, 6.7).
- Download control (`download.ts`) builds a `Blob` from `clean` and triggers an anchor `download` attribute set to the original file name including its original extension, tracked in state when the Document was loaded via Fixture/Upload (pasted text without a known name downloads as `document.txt`).

### Snippets (`snippets.ts`)

TS and Python snippet bodies are plain template strings embedded in source, each implementing the same algorithm as `classify` in `packages/scanner-core/src/ranges.ts` (tag/zero-width/bidi/variation/surrogate ranges) and iterating by code point:

```ts
export const TS_SNIPPET: string; // `for (const ch of text) { const cp = ch.codePointAt(0)!; ... }`
export const PYTHON_SNIPPET: string; // `for ch in text: cp = ord(ch); ...`
```

The TS snippet is executed directly in tests (via `new Function(...)` or a dynamic `Function` wrapper returning a `sanitizeSnippet(text: string): string`) and compared against `sanitize(text).clean` restricted to non-homoglyph removals, satisfying Requirements 6.3 and 6.4. The Python snippet is reviewed for the same logic but, having no JS runtime, is covered by an example test asserting its source text matches the documented range table rather than execution.

### Guardrails config (`guardrails.ts`)

```ts
export const GUARDRAILS_CONFIG: string; // JSON/YAML text with a denied topic
                                          // covering U+E0000–U+E007F, plus a
                                          // comment/label marking it a second
                                          // layer of defence, not a replacement
                                          // for sanitizing.
```

Rendered as read-only text with its own copy control (shared `copyText` helper).

### Reduced motion (`reduced-motion.ts`)

```ts
export function isReducedMotion(): boolean; // matchMedia('(prefers-reduced-motion: reduce)').matches
export function watchReducedMotion(onChange: (reduced: boolean) => void): () => void; // returns unsubscribe
```

A `reduced-motion` class on `<body>` is toggled by `watchReducedMotion`'s callback; `styles.css` uses that class to disable `@keyframes` flicker/pulse/glow animations and to switch the Lit_Finding outline to a static `box-shadow` instead of an animated one (Requirements 4.1, 4.2). The listener is attached once in `main.ts` and requires no reload (Requirement 4.3).

## Data Models

Reused directly from `@phantasmsoc/scanner-core`:

```ts
type Finding = {
  type: 'tag' | 'zero-width' | 'bidi' | 'variation' | 'homoglyph' | 'surrogate';
  start: number;   // code point offset, inclusive
  end: number;     // code point offset, exclusive
  decoded?: string;
  severity: 'info' | 'warn' | 'critical';
};
```

Web_UI-local types: `AppState`, `ExorcismResult`, `DiffEntry`, `CharPosition`, `GlyphMetrics` — all plain data, no classes, no hidden mutable state outside `main.ts`'s single `AppState` instance.

## Error Handling

| Failure | Handling |
| --- | --- |
| Upload: unsupported extension | Keep `documentText` unchanged; set `inputMessage` to `unsupportedExtensionMessage()`; no `scan` call. |
| Upload: `FileReader` error | Keep `documentText` unchanged; set `inputMessage` to `readFailureMessage(file.name)`. |
| Clipboard write rejects (any copy control) | Show "copy failed" message next to that control; leave the source text visible/selectable; do not clear state. |
| `navigator.clipboard` unavailable (older browser) | Treated the same as a rejected write by `clipboard.ts` (wraps the call in try/catch and feature-checks before calling). |
| Lens geometry with zero Findings | `findingsNearPointer` returns `[]`; overlay layer renders nothing; no crash on empty `findings`. |
| Very long single line in Document_View | CSS `overflow-x: auto` on the Document_View's line container plus `overflow-wrap: anywhere` fallback, so the line scrolls within the view rather than widening the page (Requirement 7.4). |

No exception thrown by `scan`/`sanitize` is expected (both are documented as total, pure functions over any string); the Web_UI does not add its own try/catch around those calls beyond what TypeScript's types already guarantee, keeping the data flow in "Architecture" accurate.

## Testing Strategy

Unit/example tests (vitest + jsdom) cover: static content and structure (Fixture_Picker fixture count, snippet/guardrails text presence and labelling, aria attributes, focus indicators, phone-width layout and touch-target sizing, theme colors, no-UI-framework dependency check against `package.json`), and binary state transitions (pointer leave, reduced-motion toggle, activation methods, zero-call network spy across the three input flows).

Property tests (vitest + fast-check, ≥100 runs each) cover the universal behaviors identified in the prework and reflection below, listed in the Correctness Properties section.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Setting the Document scans it with the Scanner

For any string used as the Document (via Fixture selection, Paste_Input, or a successfully-read Upload_Input file), the resulting Findings SHALL equal `scan` applied to that exact string, and the Document text stored SHALL equal that exact string.

**Validates: Requirements 1.3, 1.4, 1.5**

### Property 2: Document is passed to the Scanner unmodified

For any string, including strings with leading/trailing whitespace and strings containing combining-mark sequences, the value passed to `scan` when the Document is set SHALL be character-for-character identical to the input string (no trimming, no Unicode normalization).

**Validates: Requirements 1.9**

### Property 3: Unsupported upload extension leaves the Document unchanged

For any file name whose extension is not `.md`, `.txt`, `.json`, or `.html`, and for any prior Document state, selecting that file in the Upload_Input SHALL leave the Document and Findings unchanged and SHALL display a message listing the Supported_Extensions.

**Validates: Requirements 1.6**

### Property 4: A failed file read leaves the Document unchanged

For any file name and any prior Document state, if the browser's file read fails, the Document and Findings SHALL remain unchanged and a message naming that file SHALL be displayed.

**Validates: Requirements 1.7**

### Property 5: Lens containment matches pixel distance to the pointer

For any set of code-point pixel positions and any pointer position, a Finding SHALL be included in the revealed set if and only if the pixel distance from the pointer to that Finding's start position is less than or equal to the Lens_Radius (140 px).

**Validates: Requirements 2.2**

### Property 6: Lens glow is centred on the pointer

For any pointer position, the computed Lens style SHALL place the centre of the UV_Glow region at that exact pointer position.

**Validates: Requirements 2.3**

### Property 7: Findings without decoded text reveal type and code points

For any Finding whose `decoded` field is absent, and any Document text containing that Finding's span, the revealed text SHALL contain the Finding's `type` and the hexadecimal Unicode code point of every code point in `[start, end)` of that Document.

**Validates: Requirements 2.4**

### Property 8: Activating a Finding's representation lights that Finding

For any list of Findings and any index into that list, activating the Marker at that index, the Findings_List entry at that index (by tap or by keyboard focus), SHALL set the Lit_Finding to the Finding at that index, and no other Finding.

**Validates: Requirements 2.6, 2.7, 3.6**

### Property 9: Every rendered effect corresponds to a real Finding

For any Document and its Findings, every DOM element carrying a glow, flicker, or reveal effect class, rendered after scanning that Document, SHALL correspond to one Finding in that Document's Findings array.

**Validates: Requirements 2.10**

### Property 10: Findings_List renders every Finding, in order, with its fields

For any array of Findings (including an empty array and arrays with duplicate `start` values), the rendered Findings_List SHALL contain exactly one entry per Finding, in non-decreasing order of `start`, and each entry's text SHALL include that Finding's type, start offset, end offset, severity, and revealed text (decoded or fallback); when the array is empty, the list SHALL contain exactly one "no findings" entry.

**Validates: Requirements 3.4, 3.5, 3.8**

### Property 11: Reduced motion removes animation but keeps reveal state

For any set of Findings and any Lit_Finding among them, when Reduced_Motion is active, no rendered element SHALL carry a flicker, pulse, or glow animation class, and the Lit_Finding's revealed text SHALL still be rendered with a static (non-animated) UV_Glow outline class.

**Validates: Requirements 4.1, 4.2**

### Property 12: Sanitizing and rescanning use the Scanner's own functions

For any Document text, the Sanitized_File SHALL equal `sanitize(text).clean`, the Diff_View's entries SHALL be derived from exactly `sanitize(text).removed`, and the Rescan_Result SHALL equal `scan(sanitize(text).clean)`.

**Validates: Requirements 5.2, 5.3, 5.4**

### Property 13: The diff reconstructs the original Document

For any Document text, reinserting every removed code point from the Diff_View at its recorded offset into the Sanitized_File SHALL reproduce the original Document text exactly.

**Validates: Requirements 5.3**

### Property 14: Re-scanning sanitized text finds zero hidden-character Findings

For any Document text, running `scan` on `sanitize(text).clean` SHALL return zero Findings of type `tag`, `zero-width`, `bidi`, `variation`, or `surrogate`.

**Validates: Requirements 5.4, 5.5**

### Property 15: Remaining homoglyph findings after exorcism are shown as not clean

For any Document text whose Rescan_Result is non-empty, every remaining Finding SHALL be of type `homoglyph`, the Exorcism_Panel SHALL display each with its type and offsets, and SHALL label the result as not clean.

**Validates: Requirements 5.6**

### Property 16: Copying any displayed text writes exactly that text to the clipboard

For any text string presented behind a copy control (the Sanitized_File, the TypeScript Snippet, the Python Snippet, or the Guardrails_Config), activating that control SHALL call the clipboard write with exactly that string and, when the write succeeds, SHALL display a confirmation; when the write fails, SHALL display a failure message and SHALL keep that text visible.

**Validates: Requirements 5.7, 5.8, 6.2, 6.7**

### Property 17: Download preserves the original file name and extension

For any original file name with a Supported_Extension and any Sanitized_File content, triggering the download control SHALL save a file whose name and extension are identical to the original file's name and extension.

**Validates: Requirements 5.9**

### Property 18: Changing the Document clears prior exorcism output

For any Document text on which exorcism has been run, setting a new Document (of any text, including the same text again) SHALL clear the Sanitized_File, Diff_View, and Rescan_Result until exorcism is run again.

**Validates: Requirements 5.11**

### Property 19: The TypeScript snippet removes exactly the hidden-character code points

For any text, including text containing astral code points (surrogate pairs) and lone surrogates, executing the TypeScript Snippet on that text SHALL produce the same result as `sanitize(text).clean` restricted to removing only the non-homoglyph Findings, and SHALL do so by iterating code points rather than UTF-16 code units.

**Validates: Requirements 6.3, 6.4**

### Property 20: Exorcism on a Finding-free Document removes nothing

For any Document text for which `scan` returns no Findings, running exorcism SHALL leave the Sanitized_File identical to the Document text, the Diff_View empty, and the Rescan_Result empty, and the Exorcism_Panel SHALL state that nothing was removed.

**Validates: Requirements 5.10**

### Reflection Notes

The prework's per-criterion property candidates were consolidated as follows before finalizing the list above:

- Requirements 2.6, 2.7, and 3.6 all state "activating representation of Finding i lights Finding i in the other view," regardless of whether the representation is a Marker tap, a Findings_List tap, or keyboard focus. These were merged into **Property 8**, parameterized over the activation source, rather than kept as three near-identical properties.
- Requirements 5.2, 5.3, and 5.4 are each a direct pass-through to a `scanner-core` function (`sanitize`, `removed`, `scan`); rather than three separate "calls X and displays Y" properties, they were merged into **Property 12**, since testing them independently would duplicate the same input generation and differ only in which output field is checked.
- Requirement 5.5 ("zero Findings remain") is a direct corollary of `sanitize`'s contract (it removes every Finding `scan` would otherwise report, except homoglyphs) combined with Property 12; it was kept as **Property 14** rather than folded entirely into Property 12, because it asserts a stronger universal guarantee (always zero *hidden-character* Findings) that is valuable to check directly against the scanner's actual behavior, not just against the UI's pass-through wiring.
- Requirements 5.7, 5.8, 6.2, and 6.7 are the same copy-and-report-result behavior applied to four different pieces of text (Sanitized_File, two Snippets, Guardrails_Config). These were merged into one generalized **Property 16**, parameterized over which text is being copied, instead of four near-duplicate properties.
- Requirement 6.4 ("iterate by code point") is not independently observable from the outside; it is only evidenced by Requirement 6.3's output being correct even for astral and lone-surrogate code points. It was folded into **Property 19** by ensuring its generator includes such code points, rather than written as a separate property.
- Requirement 5.10 (zero-Finding Document) is the empty-input edge case of Requirements 5.2–5.5's general behavior; it was kept as its own explicit **Property 20** (rather than silently relying on generators to reach it) because the required UI message ("nothing was removed") is a distinct, user-visible behavior not otherwise asserted by Property 12 or 14.
- Requirements 1.1, 1.2, 1.8, 2.1, 2.5, 2.8, 2.9, 3.1–3.3, 3.7, 3.9, 4.3, 5.1, 6.1, 6.5, 6.6, 7.1–7.4, and 8.1–8.3 remain as example-based or integration tests (see "Testing Strategy" above): each is either a static structural/content check, a binary state transition not meaningfully randomizable, a build-time wiring concern, or (for 1.8) a zero-network invariant whose truth does not vary with input content.
