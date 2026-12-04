# Implementation Plan: Web UI

## Overview

Implementation language: TypeScript (strict, ESM), Vite with plain TypeScript and no UI framework. The plan builds a minimal vertical slice first (fixture picker, Document_View with the UV lens, basic styles), then stops at a review checkpoint so the user can judge the look. The Findings_List, paste and upload inputs, Exorcism_Panel, and polish follow.

Test setup: the root `vitest.config.ts` is not changed, and `scanner-core` tests stay in the node environment. Web tests live in `apps/web/test/*.test.ts` (already matched by the root `include`). Tests that need a DOM start with `// @vitest-environment jsdom`; tests of pure modules run in node. There are four property tests (fast-check, at least 100 runs each); all other tests are lean unit or example tests.

Every visual effect (glow, flicker, reveal, Marker) must be created only from an entry in `findings`, and animation must be disabled under Reduced_Motion (haunted-ui rule).

## Tasks

- [x] 1. Set up the web package, test tooling, and bundled fixtures
  - [x] 1.1 Configure `apps/web` for building and testing
    - In `apps/web/package.json`, add `@phantasmsoc/scanner-core` as `workspace:*` and dev dependencies `jsdom` and `fast-check`; add no UI framework
    - Do not edit the root `vitest.config.ts` or the root test environment; its `include` already matches `apps/*/test/**/*.test.ts`
    - Add `apps/web/src/vite-env.d.ts` referencing `vite/client` for `?raw` imports
    - Document in the plan notes that DOM tests use a per-file `// @vitest-environment jsdom` docblock
    - Ensure `bun run typecheck` covers `apps/web`
    - _Requirements: 8.3_

  - [x] 1.2 Create `apps/web/src/fixtures.ts`
    - `?raw` imports of at least six files from `../../../fixtures` (poisoned steering, poisoned skill, poisoned MCP tool, clean control, plus bidi-override, zero-width-readme, homoglyph-config), exposed as `FIXTURES: { name: string; content: string }[]`
    - Keep each fixture's original file name (with extension) in `name` for download
    - _Requirements: 1.1, 1.2_

  - [x] 1.3 Write the bundled-fixtures test (node environment)
    - **Property 4: Bundled fixtures keep their payloads**
    - Create `apps/web/test/fixtures.test.ts` that imports `FIXTURES` from `../src/fixtures` (the same `?raw` path the app uses), reads each `fixtures/<name>.expected.json` with `node:fs`, and asserts `scan(content)` equals the expected Findings for every Fixture
    - Assert every `.expected.json` in `fixtures/` has a matching `FIXTURES` entry and that `FIXTURES` has at least six entries including a poisoned steering, skill, MCP tool, and clean control file
    - This test is not optional: it guards the demo content the page ships with
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.9**

- [x] 2. Implement state, reveal text, and lens geometry
  - [x] 2.1 Create `apps/web/src/state.ts`
    - Define `InputMode`, `AppState`, `ExorcismResult`
    - Implement `setDocument(text)` returning `{ findings }` via `scan` with no trim or normalize
    - Implement `setLitFinding(state, index)` shared by tap and focus handlers
    - Implement `withDocument(state, text)` that updates `documentText` and `findings` and clears `exorcism` and `litFindingIndex` in the same update
    - _Requirements: 1.3, 1.4, 1.5, 1.9, 2.6, 2.7, 3.6, 5.11_

  - [x] 2.2 Create `apps/web/src/reveal.ts`
    - Implement `revealText(documentText, finding)` returning `decoded` when present, otherwise `"{type} U+XXXX ..."` for each code point in `[start, end)` (iterate by code point)
    - _Requirements: 2.4, 3.4_

  - [x] 2.3 Create `apps/web/src/lens.ts`
    - Export `LENS_RADIUS_PX = 140`, `CharPosition`, `GlyphMetrics`
    - Implement `layoutCodePoints`, `findingsNearPointer` (distance <= radius from the Finding start position), and `lensStyle` (radial-gradient centred on the pointer)
    - Return `[]` and do not throw for empty `findings`
    - _Requirements: 2.2, 2.3, 2.9_

  - [x]* 2.4 Write property test for lens reveal
    - **Property 1: Lens reveal matches findings**
    - Generate text with hidden characters, run `scan`, use fixed `GlyphMetrics`, and a random pointer; assert the revealed set equals the Findings within 140 px and each revealed text equals `decoded` or the type and code point fallback; include the zero-Finding case
    - Runs in node; no jsdom needed
    - **Validates: Requirements 2.2, 2.4, 2.9, 2.10**

- [x] 3. Build the vertical slice: fixture picker and Document_View with lens
  - [x] 3.1 Create `apps/web/src/inputs.ts` with the Fixture_Picker only
    - Populate a `<select>` from `FIXTURES`; on change call `withDocument` with the Fixture content and remember the Fixture file name for download
    - Leave paste and upload for task 6
    - _Requirements: 1.1, 1.3_

  - [x] 3.2 Create `apps/web/src/document-view.ts`
    - Render each code point, wrapping Finding spans in `<mark data-finding-index>` Markers; render a base layer and an overlay layer holding only revealed text
    - Handle `pointermove` and `pointerleave` for `pointerType` mouse or pen only: update the Lens and overlay using `lens.ts` and `reveal.ts`; remove the Lens on leave and keep only the Lit_Finding revealed
    - Handle touch tap on a Marker via `setLitFinding`; attach no drag handlers for touch
    - Render a "no hidden characters found" message and no Marker, Lens, or overlay when `findings` is empty
    - Create effect classes only while iterating `findings`; for the Lit_Finding add a static outline class (animation classes are gated by the `reduced-motion` body class added in task 8)
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.8, 2.9, 2.10_

  - [x] 3.3 Create `apps/web/src/styles.css` with basic styles
    - Dark background, monospace Document_View with `overflow-x: auto` and `overflow-wrap: anywhere`, UV_Glow `#B829FF` accent for Markers, Lens, and Lit_Findings, readable body text
    - Visible focus indicator on interactive controls
    - Phone-width polish and reduced-motion rules come in task 8
    - _Requirements: 7.4, 8.1, 8.2, 3.9_

  - [x] 3.4 Wire the minimal page in `apps/web/index.html` and `apps/web/src/main.ts`
    - Page structure with the Fixture_Picker and Document_View only
    - In `main.ts` hold the single `AppState`, import `styles.css`, connect the Fixture_Picker, `scan`, and Document_View, and load an initial poisoned Fixture so the page opens with the lens working
    - _Requirements: 1.3, 2.1, 2.2, 2.3, 8.3_

- [x] 4. STOP checkpoint - Review the look before continuing
  - **STOP: execution pauses here for the user to review the look.** Do not start task 5 or any later task until the user approves
  - Ensure all tests pass, then ask the user to run `bun run --cwd apps/web dev` (or the web package's dev script) manually and review the page: the dark theme, UV glow, Markers, and the lens reveal over a fixture
  - Apply any style or layout feedback from the user before moving on

- [x] 5. Add the Findings_List and Reveal_All_Control
  - [x] 5.1 Create `apps/web/src/findings-list.ts` and wire it into `index.html` and `main.ts`
    - `<button aria-expanded>` labelled "Reveal all" toggling the list on click, Enter, and Space
    - `<ul role="list" aria-label="Findings">` with one `<li tabindex="0">` per Finding in the order given, showing type, start, end, severity, and `revealText`; `focus` and tap call `setLitFinding`
    - Render a single "No findings" entry when empty
    - _Requirements: 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x]* 5.2 Write property test for the Findings_List
    - **Property 2: Findings list matches scan() output**
    - Use `// @vitest-environment jsdom`; for generated text render the list from `scan(text)` and assert entry count, order, and that each entry contains type, start, end, severity, and revealed text; zero Findings yields exactly one "no findings" entry
    - **Validates: Requirements 3.4, 3.5, 3.8**

- [x] 6. Add paste and upload inputs
  - [x] 6.1 Extend `apps/web/src/inputs.ts` and wire into `index.html` and `main.ts`
    - Export `SUPPORTED_EXTENSIONS`, `hasSupportedExtension`, `unsupportedExtensionMessage` (lists all four extensions), `readFailureMessage(fileName)`
    - Paste_Input `<textarea>` calls `withDocument` with the exact value (no trim or normalize); Upload_Input `<input type="file">` with `FileReader.readAsText`
    - On unsupported extension or read error set `inputMessage` and leave the Document unchanged; track the loaded file name for download
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.9_

  - [x]* 6.2 Write unit tests for inputs
    - Use `// @vitest-environment jsdom`
    - Cover unsupported extension keeps the Document and lists the extensions, failed read names the file and keeps the Document, paste passes leading and trailing whitespace unchanged to `scan`, and zero calls to `fetch`, `XMLHttpRequest`, and `WebSocket` across fixture, paste, and upload flows
    - _Requirements: 1.6, 1.7, 1.8, 1.9_

- [x] 7. Add the Exorcism_Panel
  - [x] 7.1 Add `runExorcism` to `apps/web/src/state.ts` and create `apps/web/src/diff.ts`
    - `runExorcism(documentText)` returns `{ clean, removed, rescanFindings }` via `sanitize` and `scan`
    - `buildDiff(documentText, removed)` returns one entry per removed code point with code point, type, and offset; `reconstruct(clean, diff)` rebuilds the original
    - _Requirements: 5.2, 5.3, 5.4_

  - [x] 7.2 Create `apps/web/src/clipboard.ts` and `apps/web/src/download.ts`
    - `copyText(text, onResult)` feature-checks `navigator.clipboard`, wraps `writeText` in try/catch, reports success or failure
    - `downloadPayload(text, fileName)` returns `{ text, fileName }` unchanged (default name `document.txt` for pasted text); `downloadText` builds a `Blob` and triggers an anchor `download` from it
    - _Requirements: 5.7, 5.8, 5.9, 6.2, 6.7_

  - [x] 7.3 Create `apps/web/src/snippets.ts` and `apps/web/src/guardrails.ts`
    - `TS_SNIPPET` and `PYTHON_SNIPPET` iterate by code point and remove tag, zero-width, bidi, variation, and surrogate ranges matching `packages/scanner-core/src/ranges.ts`
    - `GUARDRAILS_CONFIG` has a denied topic for U+E0000 to U+E007F and a label stating it is a second layer of defence, not a replacement for sanitizing
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6_

  - [x] 7.4 Create `apps/web/src/exorcism-panel.ts` and wire it into `index.html`, `main.ts`, and `styles.css`
    - "Run exorcism" button calling `runExorcism`; Sanitized_File in a read-only element with copy and download controls, Diff_View from `buildDiff`, Rescan_Result (zero-hidden-characters confirmation, or remaining Findings labelled "not clean")
    - State "nothing was removed" with a zero-Finding Rescan_Result for Finding-free Documents; clear the output when the Document changes
    - Show TypeScript and Python Snippets and the Guardrails_Config with its second-layer label, each with a copy control using `copyText`; on failure show "copy failed" and keep the text visible
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 6.1, 6.2, 6.5, 6.6, 6.7_

  - [x]* 7.5 Write property test for the sanitized download
    - **Property 3: Sanitized download has zero hidden-character findings**
    - For generated text and file names, assert `downloadPayload(runExorcism(text).clean, name).text` equals `sanitize(text).clean`, keeps the file name and extension, and `scan` of it has zero `tag`, `zero-width`, `bidi`, `variation`, or `surrogate` Findings
    - Runs in node; no jsdom needed
    - **Validates: Requirements 5.2, 5.4, 5.5, 5.9**

  - [x]* 7.6 Write unit tests for snippets and diff
    - Execute `TS_SNIPPET` via `new Function` on fixed samples (including an astral code point and a lone surrogate) and compare with `sanitize(text).clean` minus homoglyph handling
    - Assert the Python snippet source lists the same character ranges as the scanner's range table in `packages/scanner-core/src/ranges.ts`
    - Assert `reconstruct(clean, buildDiff(...))` equals the original for a fixture
    - _Requirements: 6.3, 6.4, 5.3_

  - [x]* 7.7 Write unit tests for the panel
    - Use `// @vitest-environment jsdom`
    - Cover the "nothing was removed" message for a clean Document, the "zero hidden-character Findings remain" confirmation, copy success and failure messages with the text kept visible, and that changing the Document clears the output
    - _Requirements: 5.5, 5.8, 5.10, 5.11, 6.2, 6.7_

  - [ ] 7.8 STOP checkpoint - Review the exorcism panel before continuing
    - **STOP: execution pauses here for the user to review the exorcism panel, the status line, the vignette and the stronger lens.** Do not start task 8 until the user approves

- [ ] 8. Add reduced motion, phone layout, and final polish
  - [ ] 8.1 Create `apps/web/src/reduced-motion.ts` and finish `styles.css` and `main.ts`
    - `isReducedMotion()` and `watchReducedMotion(onChange)` returning an unsubscribe function, based on `matchMedia('(prefers-reduced-motion: reduce)')`; attach once in `main.ts` to toggle `body.reduced-motion` without reload
    - `body.reduced-motion` disables flicker, pulse, and glow keyframes and keeps a static outline for the Lit_Finding
    - Phone-width layout (360 to 599 px): single column, no horizontal page scroll, 44 by 44 px minimum touch targets, Fixture_Picker above the fold, "Reveal all" visible without scrolling; body text contrast of at least 4.5:1
    - _Requirements: 3.1, 3.9, 4.1, 4.2, 4.3, 7.1, 7.2, 7.3, 8.1, 8.2_

  - [ ]* 8.2 Write unit tests for structure and static content
    - Use `// @vitest-environment jsdom`
    - Cover Reveal_All_Control `aria-expanded` toggling and Tab reachability, Findings_List role and accessible name, pointer leave removes the Lens, touch input attaches no drag Lens, reduced-motion media change toggles `body.reduced-motion`, and `apps/web/package.json` declares no UI framework
    - _Requirements: 2.5, 2.8, 3.3, 3.7, 4.3, 8.3_

- [ ] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP; task 1.3 (bundled fixtures) is deliberately not optional
- Task 4 is a STOP point: execution pauses for the user to review the look before task 5 starts
- Each task references specific requirements for traceability
- Four property tests validate the correctness properties in the design (Properties 1 to 4); the rest are lean unit tests
- Do not change the root `vitest.config.ts`; DOM tests opt in to jsdom with a per-file `// @vitest-environment jsdom` docblock
- Run tests with `bun run test` and typecheck with `bun run typecheck`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "3.1", "3.2", "3.3"] },
    { "id": 4, "tasks": ["3.4"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5.1", "7.1", "7.2", "7.3"] },
    { "id": 7, "tasks": ["5.2", "6.1", "7.5", "7.6"] },
    { "id": 8, "tasks": ["6.2", "7.4"] },
    { "id": 9, "tasks": ["7.7"] },
    { "id": 10, "tasks": ["7.8"] },
    { "id": 11, "tasks": ["8.1"] },
    { "id": 12, "tasks": ["8.2"] },
    { "id": 13, "tasks": ["9"] }
  ]
}
```
