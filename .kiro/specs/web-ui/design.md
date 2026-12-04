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

Each `*.ts` module other than `main.ts` exposes pure functions wherever the requirement is about *what* to compute (geometry, reveal text, diff entries, snippet bodies) so those functions are directly testable without a DOM. DOM wiring (`main.ts`, `document-view.ts`, `findings-list.ts`, `exorcism-panel.ts`, `inputs.ts`) calls these pure functions and is covered by targeted example tests that opt in to jsdom per file.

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
- Download control (`download.ts`, pure `downloadPayload` plus `downloadText`) builds a `Blob` from `clean` and triggers an anchor `download` attribute set to the original file name including its original extension, tracked in state when the Document was loaded via Fixture/Upload (pasted text without a known name downloads as `document.txt`).

### Snippets (`snippets.ts`)

TS and Python snippet bodies are plain template strings embedded in source, each implementing the same algorithm as `classify` in `packages/scanner-core/src/ranges.ts` (tag/zero-width/bidi/variation/surrogate ranges) and iterating by code point:

```ts
export const TS_SNIPPET: string; // `for (const ch of text) { const cp = ch.codePointAt(0)!; ... }`
export const PYTHON_SNIPPET: string; // `for ch in text: cp = ord(ch); ...`
```

The TS snippet is executed in a unit test (via `new Function(...)` returning a `sanitizeSnippet(text: string): string`) on fixed samples and compared against `sanitize(text).clean` restricted to non-homoglyph removals, satisfying Requirements 6.3 and 6.4. The Python snippet has no JS runtime, so an example test asserts that its source lists the same character ranges as the scanner's range table in `packages/scanner-core/src/ranges.ts`.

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

**Test environment.** The root `vitest.config.ts` is not changed and stays on the default node environment, so `scanner-core` tests are unaffected. Its `include` already matches `apps/*/test/**/*.test.ts`. Web tests that need a DOM start with the docblock `// @vitest-environment jsdom`. Tests of pure modules (Properties 1, 3, and 4, snippet and diff tests) run in node and need no docblock. `jsdom` is a dev dependency of `apps/web` only.

**Fixture test.** `apps/web/src/fixtures.ts` imports Fixtures with Vite `?raw`, which vitest resolves natively. The fixture test imports `FIXTURES` from that module, so it checks the same bytes the app bundles. It reads each `fixtures/<name>.expected.json` with `node:fs` and compares it to `scan(content)` (Property 4).

**Download helper.** `download.ts` exports a pure `downloadPayload(text, fileName)` returning `{ text, fileName }`, which `downloadText` turns into a `Blob` and anchor click. Property 3 tests `downloadPayload` fed by `runExorcism`, so it needs no DOM.

**Property tests** (vitest + fast-check, at least 100 runs each) cover the four properties in Correctness Properties.

**Unit/example tests** are kept lean:
- Static content and structure: Fixture_Picker fixture count and required kinds, `aria-expanded` toggling, Findings_List role and name, no-UI-framework dependency check against `package.json`.
- State and DOM transitions: pointer leave removes the Lens, touch attaches no drag Lens, reduced-motion media change toggles `body.reduced-motion`.
- Inputs: unsupported extension, failed read, no trim or normalize, zero network calls.
- Exorcism: TypeScript snippet equals `sanitize(...).clean` on fixed samples (including an astral code point and a lone surrogate), Python snippet source lists the same character ranges as `packages/scanner-core/src/ranges.ts`, diff reconstruction, copy success and failure, "nothing was removed" and confirmation messages.


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The Web_UI keeps four properties. Everything else is covered by a small number of unit and example tests (see Testing Strategy).

### Property 1: Lens reveal matches findings

For any Document text, its `scan` Findings, any pointer position, and deterministic glyph metrics, the set of Findings revealed by the Lens SHALL be exactly the Findings whose start position is within the Lens_Radius (140 px) of the pointer, and the text revealed for each SHALL be its `decoded` text when present, otherwise its type and the hexadecimal code point of every code point in `[start, end)`. A Document with zero Findings reveals nothing.

**Validates: Requirements 2.2, 2.4, 2.9, 2.10**

### Property 2: Findings list matches scan() output

For any Document text, the rendered Findings_List SHALL contain exactly one entry per Finding returned by `scan(text)`, in the same order, and each entry SHALL include that Finding's type, start offset, end offset, severity, and revealed text. When `scan(text)` returns no Findings, the list SHALL contain exactly one "no findings" entry.

**Validates: Requirements 3.4, 3.5, 3.8**

### Property 3: Sanitized download has zero hidden-character findings

For any Document text and any original file name, the text of the file produced by the download control SHALL equal `sanitize(text).clean`, SHALL keep the original file name and extension, and `scan` on that text SHALL return zero Findings of type `tag`, `zero-width`, `bidi`, `variation`, or `surrogate`.

**Validates: Requirements 5.2, 5.4, 5.5, 5.9**

### Property 4: Bundled fixtures keep their payloads

For every Fixture bundled in the Web_UI (imported through the same `?raw` path the app uses, via `FIXTURES` in `fixtures.ts`), `scan` on the Fixture content SHALL return exactly the Findings listed in the matching `fixtures/<name>.expected.json`. Every `.expected.json` file in `fixtures/` SHALL have a matching entry in `FIXTURES`, so a bundled Fixture cannot lose its payload and no Fixture is silently dropped.

**Validates: Requirements 1.1, 1.2, 1.3, 1.9**

## Test Selection Notes

Four properties are enough because the other behaviors are either direct pass-throughs to `scanner-core` (whose own tests cover them) or binary structural checks:

- Setting the Document, unmodified pass-through to `scan`, and clearing exorcism output on Document change are covered by Property 2 (list equals `scan`) and Property 4 (fixture content equals `scan`), plus a short state unit test for `withDocument`.
- Diff reconstruction, the TypeScript snippet equivalence, and copy/download behavior are covered by unit tests with fixed samples (one sample with an astral code point and one with a lone surrogate for the snippet) and by Property 3 for the download content.
- Requirements 2.5, 2.6, 2.7, 2.8, 3.1 to 3.3, 3.6, 3.7, 3.9, 4.1 to 4.3, 5.1, 5.6 to 5.8, 5.10, 5.11, 6.1, 6.2, 6.5 to 6.7, 7.1 to 7.4, and 8.1 to 8.3 are static content, structure, or state transitions and are covered by example tests or by review of the look at the STOP checkpoint.
