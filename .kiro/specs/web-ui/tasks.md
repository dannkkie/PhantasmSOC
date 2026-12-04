# Implementation Plan: Web UI

## Overview

Implementation language: TypeScript (strict, ESM), Vite with plain TypeScript and no UI framework. Pure logic modules (state, reveal, lens geometry, diff, snippets) are built first and tested with fast-check. DOM modules follow, then styles and final wiring in `main.ts`. All web tests live in `apps/web/test/*.test.ts` and run under vitest with jsdom. Property tests use fast-check with at least 100 runs.

Every visual effect (glow, flicker, reveal, Marker) must be created only from an entry in `findings`, and animation must be disabled under Reduced_Motion (haunted-ui rule).

## Tasks

- [ ] 1. Set up the web package, test tooling, and bundled fixtures
  - In `apps/web/package.json`, add `@phantasmsoc/scanner-core` as `workspace:*` and dev dependencies `jsdom` and `fast-check`; add no UI framework
  - Make `apps/web/test/*.test.ts` run under vitest with the jsdom environment (per-file `// @vitest-environment jsdom` or the root `vitest.config.ts`), so `bun run test` picks them up
  - Add a Vite `?raw` type declaration (`apps/web/src/vite-env.d.ts` referencing `vite/client`)
  - Create `apps/web/src/fixtures.ts` with `?raw` imports of at least six files from `../../../fixtures` (poisoned steering, poisoned skill, poisoned MCP tool, clean control, plus bidi-override, zero-width-readme, homoglyph-config) exposed as `FIXTURES: { name: string; content: string }[]`; keep each fixture's original file name for download
  - Ensure `bun run typecheck` covers `apps/web`
  - _Requirements: 1.1, 1.2, 8.3_

- [ ] 2. Implement application state and scanner wiring
  - [ ] 2.1 Create `apps/web/src/state.ts`
    - Define `InputMode`, `AppState`, `ExorcismResult`
    - Implement `setDocument(text)` returning `{ findings }` via `scan` with no trim or normalize
    - Implement `runExorcism(documentText)` returning `{ clean, removed, rescanFindings }` via `sanitize` and `scan`
    - Implement `setLitFinding(state, index)` shared by tap and focus handlers, and a `withDocument(state, text)` update that clears `exorcism` and `litFindingIndex` in the same update
    - _Requirements: 1.3, 1.4, 1.5, 1.9, 2.6, 2.7, 3.6, 5.2, 5.4, 5.11_

  - [ ]* 2.2 Write property test for setting the Document
    - **Property 1: Setting the Document scans it with the Scanner**
    - **Validates: Requirements 1.3, 1.4, 1.5**

  - [ ]* 2.3 Write property test for unmodified Document text
    - **Property 2: Document is passed to the Scanner unmodified**
    - Include generators for leading/trailing whitespace and combining-mark sequences
    - **Validates: Requirements 1.9**

  - [ ]* 2.4 Write property test for sanitize/rescan pass-through
    - **Property 12: Sanitizing and rescanning use the Scanner's own functions**
    - **Validates: Requirements 5.2, 5.3, 5.4**

  - [ ]* 2.5 Write property test for rescan of sanitized text
    - **Property 14: Re-scanning sanitized text finds zero hidden-character Findings**
    - **Validates: Requirements 5.4, 5.5**

  - [ ]* 2.6 Write property test for clearing exorcism on Document change
    - **Property 18: Changing the Document clears prior exorcism output**
    - **Validates: Requirements 5.11**

  - [ ]* 2.7 Write property test for Finding-free Documents
    - **Property 20: Exorcism on a Finding-free Document removes nothing**
    - Cover the state-level result (clean equals text, empty removed, empty rescan)
    - **Validates: Requirements 5.10**

- [ ] 3. Implement reveal text and lens geometry
  - [ ] 3.1 Create `apps/web/src/reveal.ts`
    - Implement `revealText(documentText, finding)` returning `decoded` when present, otherwise `"{type} U+XXXX ..."` for each code point in `[start, end)` (iterate by code point)
    - _Requirements: 2.4, 3.4_

  - [ ]* 3.2 Write property test for fallback reveal text
    - **Property 7: Findings without decoded text reveal type and code points**
    - **Validates: Requirements 2.4**

  - [ ] 3.3 Create `apps/web/src/lens.ts`
    - Export `LENS_RADIUS_PX = 140`, `CharPosition`, `GlyphMetrics`
    - Implement `layoutCodePoints`, `findingsNearPointer` (distance <= radius from the Finding start position), and `lensStyle` (radial-gradient centred on the pointer)
    - Return `[]` and do not throw for empty `findings`
    - _Requirements: 2.2, 2.3_

  - [ ]* 3.4 Write property test for lens containment
    - **Property 5: Lens containment matches pixel distance to the pointer**
    - **Validates: Requirements 2.2**

  - [ ]* 3.5 Write property test for lens centring
    - **Property 6: Lens glow is centred on the pointer**
    - **Validates: Requirements 2.3**

- [ ] 4. Implement diff, snippets, and guardrails config
  - [ ] 4.1 Create `apps/web/src/diff.ts`
    - Implement `DiffEntry`, `buildDiff(documentText, removed)` (one entry per removed code point with code point, type, offset) and `reconstruct(clean, diff)`
    - _Requirements: 5.3_

  - [ ]* 4.2 Write property test for diff reconstruction
    - **Property 13: The diff reconstructs the original Document**
    - **Validates: Requirements 5.3**

  - [ ] 4.3 Create `apps/web/src/snippets.ts` and `apps/web/src/guardrails.ts`
    - `TS_SNIPPET` and `PYTHON_SNIPPET` iterate by code point and remove tag, zero-width, bidi, variation, and surrogate ranges matching `packages/scanner-core/src/ranges.ts`
    - `GUARDRAILS_CONFIG` has a denied topic for U+E0000 to U+E007F and a label stating it is a second layer of defence, not a replacement for sanitizing
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6_

  - [ ]* 4.4 Write property test for the TypeScript snippet
    - **Property 19: The TypeScript snippet removes exactly the hidden-character code points**
    - Execute `TS_SNIPPET` via `new Function`, compare with `sanitize(text).clean` minus homoglyph handling; generators include astral code points and lone surrogates
    - Add an example test that the Python snippet source lists the same ranges as the range table
    - **Validates: Requirements 6.3, 6.4**

- [ ] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement browser helpers
  - [ ] 6.1 Create `apps/web/src/clipboard.ts` and `apps/web/src/download.ts`
    - `copyText(text, onResult)` feature-checks `navigator.clipboard`, wraps `writeText` in try/catch, reports success or failure
    - `downloadText(text, fileName)` builds a `Blob` and triggers an anchor `download` with the exact original name and extension; default name `document.txt` for pasted text
    - _Requirements: 5.7, 5.8, 5.9, 6.2, 6.7_

  - [ ] 6.2 Create `apps/web/src/reduced-motion.ts`
    - `isReducedMotion()` and `watchReducedMotion(onChange)` returning an unsubscribe function, based on `matchMedia('(prefers-reduced-motion: reduce)')`
    - _Requirements: 4.1, 4.3_

- [ ] 7. Implement the Document_View
  - [ ] 7.1 Create `apps/web/src/document-view.ts`
    - Render each code point, wrapping Finding spans in `<mark data-finding-index>` Markers; render a base layer and an overlay layer holding only revealed text
    - Handle `pointermove`/`pointerleave` for `pointerType` mouse or pen only: update the Lens and overlay using `lens.ts`; remove the Lens on leave and keep only the Lit_Finding revealed
    - Handle touch tap on a Marker via `setLitFinding`; attach no drag handlers for touch
    - Render a "no hidden characters found" message and no Marker, Lens, or overlay when `findings` is empty
    - Create effect classes only while iterating `findings`; under Reduced_Motion use a static outline class for the Lit_Finding and no animation classes
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.8, 2.9, 2.10, 4.1, 4.2_

  - [ ]* 7.2 Write property test for effects tied to Findings
    - **Property 9: Every rendered effect corresponds to a real Finding**
    - **Validates: Requirements 2.10**

  - [ ]* 7.3 Write property test for reduced motion rendering
    - **Property 11: Reduced motion removes animation but keeps reveal state**
    - **Validates: Requirements 4.1, 4.2**

- [ ] 8. Implement the Findings_List and Reveal_All_Control
  - [ ] 8.1 Create `apps/web/src/findings-list.ts`
    - `<button aria-expanded>` labelled "Reveal all" toggling the list on click, Enter, and Space
    - `<ul role="list" aria-label="Findings">` with one `<li tabindex="0">` per Finding in the given order, showing type, start, end, severity, and `revealText`; `focus` and tap call `setLitFinding`
    - Render a single "No findings" entry when empty
    - _Requirements: 2.7, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 8.2 Write property test for list rendering
    - **Property 10: Findings_List renders every Finding, in order, with its fields**
    - **Validates: Requirements 3.4, 3.5, 3.8**

  - [ ]* 8.3 Write property test for activation
    - **Property 8: Activating a Finding's representation lights that Finding**
    - Parameterize over Marker tap, list tap, and list focus
    - **Validates: Requirements 2.6, 2.7, 3.6**

- [ ] 9. Implement inputs
  - [ ] 9.1 Create `apps/web/src/inputs.ts`
    - Export `SUPPORTED_EXTENSIONS`, `hasSupportedExtension`, `unsupportedExtensionMessage` (lists all four extensions), `readFailureMessage(fileName)`
    - Wire Fixture_Picker `<select>`, Paste_Input `<textarea>` (no trim or normalize), and Upload_Input `<input type="file">` with `FileReader.readAsText`; on unsupported extension or read error set `inputMessage` and leave the Document unchanged
    - Track the loaded file name for download
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.9_

  - [ ]* 9.2 Write property test for unsupported extensions
    - **Property 3: Unsupported upload extension leaves the Document unchanged**
    - **Validates: Requirements 1.6**

  - [ ]* 9.3 Write property test for failed reads
    - **Property 4: A failed file read leaves the Document unchanged**
    - **Validates: Requirements 1.7**

  - [ ]* 9.4 Write integration test for zero network use
    - Spy on `globalThis.fetch`, `XMLHttpRequest`, and `WebSocket` across fixture, paste, and upload flows and assert zero calls
    - _Requirements: 1.8_

- [ ] 10. Implement the Exorcism_Panel
  - [ ] 10.1 Create `apps/web/src/exorcism-panel.ts`
    - "Run exorcism" button calling `runExorcism`; show Sanitized_File in a read-only element with copy and download controls, Diff_View from `buildDiff`, and Rescan_Result (zero-hidden-types confirmation, or remaining Findings labelled "not clean")
    - State "nothing was removed" with zero-Finding Rescan_Result for Finding-free Documents
    - Show TypeScript and Python Snippets and the Guardrails_Config with its second-layer label, each with a copy control using `copyText`; on failure show "copy failed" and keep the text visible
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 6.1, 6.2, 6.5, 6.6, 6.7_

  - [ ]* 10.2 Write property test for remaining Findings
    - **Property 15: Remaining homoglyph findings after exorcism are shown as not clean**
    - **Validates: Requirements 5.6**

  - [ ]* 10.3 Write property test for copy controls
    - **Property 16: Copying any displayed text writes exactly that text to the clipboard**
    - Parameterize over Sanitized_File, TS snippet, Python snippet, and Guardrails_Config, with success and failure clipboard mocks
    - **Validates: Requirements 5.7, 5.8, 6.2, 6.7**

  - [ ]* 10.4 Write property test for download naming
    - **Property 17: Download preserves the original file name and extension**
    - **Validates: Requirements 5.9**

  - [ ]* 10.5 Write unit tests for the panel
    - Cover the Finding-free message (Property 20 at the UI level), the "zero hidden-character Findings remain" confirmation, snippet and guardrails labelling, and presence on the same page with no routing
    - _Requirements: 5.1, 5.5, 5.10, 6.1, 6.5, 6.6_

- [ ] 11. Implement styles
  - Create `apps/web/src/styles.css`: dark background, UV_Glow `#B829FF` accent for Markers, Lens, and Lit_Findings, body text contrast of at least 4.5:1
  - Visible focus indicator on every interactive control
  - Phone-width layout (360 to 599 px): single column, no horizontal page scroll, 44 by 44 px minimum touch targets, Fixture_Picker above the fold, "Reveal all" visible without scrolling
  - Document_View lines scroll horizontally inside the view or wrap (`overflow-x: auto`, `overflow-wrap: anywhere`)
  - `body.reduced-motion` disables flicker, pulse, and glow keyframes and uses a static `box-shadow` outline for the Lit_Finding
  - _Requirements: 3.1, 3.9, 4.1, 4.2, 7.1, 7.2, 7.3, 7.4, 8.1, 8.2_

- [ ] 12. Wire the application together
  - [ ] 12.1 Update `apps/web/index.html` and `apps/web/src/main.ts`
    - Add the page structure: inputs, Document_View, Reveal_All_Control and Findings_List, Exorcism_Panel on one page
    - In `main.ts` hold the single `AppState`, import `styles.css`, connect inputs, `scan`, Document_View, Findings_List, and Exorcism_Panel, and attach `watchReducedMotion` once to toggle `body.reduced-motion` without reload
    - Load an initial Fixture so the page opens with a Document
    - _Requirements: 1.3, 3.1, 4.3, 5.1, 5.11, 8.3_

  - [ ]* 12.2 Write unit tests for structure and static content
    - Fixture_Picker lists at least six Fixtures including the four required kinds
    - Reveal_All_Control `aria-expanded` toggling and Tab reachability; Findings_List role and accessible name
    - Pointer leave removes the Lens; touch input attaches no drag Lens; reduced-motion media change toggles `body.reduced-motion` without reload
    - `apps/web/package.json` declares no UI framework and imports `scan` and `sanitize` from `@phantasmsoc/scanner-core`
    - _Requirements: 1.1, 2.5, 2.8, 3.1, 3.3, 3.7, 3.9, 4.3, 7.1, 7.2, 8.3_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design (Properties 1 to 20)
- Unit tests validate static content, structure, and state transitions
- Run tests with `bun run test` and typecheck with `bun run typecheck`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "3.3", "4.1", "4.3"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "3.2", "3.4", "3.5", "4.2", "4.4"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6.1", "6.2", "9.1"] },
    { "id": 5, "tasks": ["7.1", "8.1", "9.2", "9.3", "9.4", "10.1"] },
    { "id": 6, "tasks": ["7.2", "7.3", "8.2", "8.3", "10.2", "10.3", "10.4", "10.5", "11"] },
    { "id": 7, "tasks": ["12.1"] },
    { "id": 8, "tasks": ["12.2"] },
    { "id": 9, "tasks": ["13"] }
  ]
}
```
