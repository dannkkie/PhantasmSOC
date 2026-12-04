# Implementation Plan: Scanner

## Overview

Implement `scan` and `sanitize` in `packages/scanner-core` (TypeScript, strict, ESM, zero runtime dependencies) following design.md: code point walk, range classification, run detection with decoding and severity, homoglyph pass, then sanitize. All tests live in `packages/scanner-core/test/` as `*.test.ts`, run with vitest, and use `fast-check` for the nine correctness properties. Only files under `packages/scanner-core` are touched. `apps/web`, `packages/cli` and `packages/mcp` are not modified.

## Tasks

- [ ] 1. Implement code point walk and range classification
  - [ ] 1.1 Create `src/ranges.ts` with range tables and classification
    - Export the `Finding` type and a `HiddenType` classifier: given a code point, return `tag`, `zero-width`, `bidi`, `variation`, `surrogate` or `undefined`
    - Ranges: tag U+E0000–E007F; zero-width U+200B–200D, U+2060, U+FEFF; bidi U+202A–202E, U+2066–2069; variation U+FE00–FE0F, U+E0100–E01EF
    - _Requirements: 1.1, 1.6_

  - [ ] 1.2 Create `src/codepoints.ts` with the UTF-16 code point walk
    - Read code units directly; combine valid high+low pairs into one code point; mark lone or interleaved surrogates as their own code point with `isLoneSurrogate`
    - Return `{ codePoint, codeUnitStart, isLoneSurrogate }` records; never call `normalize`, never throw on malformed input
    - _Requirements: 1.1, 1.4, 1.5_

- [ ] 2. Implement run detection, decoding and severity
  - [ ] 2.1 Create `src/runs.ts`
    - Merge maximal adjacent same-type hidden code points into Findings with code point `start`/`end`
    - Decode tag runs (code point − 0xE0000); decode variation runs when every selector maps to a printable ASCII byte (U+FE00–FE0F → 0–15, U+E0100–E01EF → 16–255), otherwise omit `decoded`
    - Assign severity: `critical` for tag and bidi; `warn` for variation, surrogate, zero-width; `info` for a single U+FEFF at offset 0
    - _Requirements: 1.2, 1.6, 1.8, 1.9, 1.10_

- [ ] 3. Implement homoglyph detection
  - [ ] 3.1 Create `src/homoglyph.ts`
    - Export the static `LOOKALIKE_TABLE` (Cyrillic and Greek code points → single Latin letter, e.g. U+0430 → `a`, U+03BF → `o`)
    - Find maximal runs of Unicode letters containing at least one Latin letter and at least one table character; emit a `homoglyph` Finding spanning the word with `decoded` set to the Latin spelling and severity `warn`
    - _Requirements: 1.3, 1.8_

- [ ] 4. Wire up `scan` and add scan property tests
  - [ ] 4.1 Implement `scan` in `src/index.ts`
    - Run the code point walk, run detection and homoglyph pass; merge and sort Findings ascending by `start`; return `[]` when nothing is found
    - Export `Finding` and `scan` from the single entry point (`sanitize` is added in task 6.1); no I/O anywhere
    - _Requirements: 1.1, 1.4, 1.6, 1.11, 1.12, 1.13_

  - [ ]* 4.2 Create shared fast-check arbitraries in `test/arbitraries.ts`
    - Arbitraries for: printable ASCII strings, carrier text of Visible_Characters not in the Lookalike_Table, tag-run encoder, variation-selector encoder, Latin words with lookalike substitution (import `LOOKALIKE_TABLE` from `../src/homoglyph`), and arbitrary strings mixing hidden characters, lone surrogates and homoglyphs
    - _Requirements: 9.1_

  - [ ]* 4.3 Write property test for tag run round trip
    - File: `test/property-1-tag-roundtrip.test.ts`
    - **Property 1: Tag run round trip**
    - Comment/name tag: `Property 1: Tag run round trip` and `Validates: Requirements 1.1, 1.2`
    - **Validates: Requirements 1.1, 1.2, 9.2**

  - [ ]* 4.4 Write property test for no false positives
    - File: `test/property-2-no-false-positives.test.ts`
    - **Property 2: No false positives**
    - Comment/name tag: `Property 2: No false positives` and `Validates: Requirements 1.1, 1.13`
    - **Validates: Requirements 1.1, 1.13, 9.3**

  - [ ]* 4.5 Write property test for ordered, bounded, non-overlapping findings
    - File: `test/property-5-findings-ordering.test.ts`
    - **Property 5: Findings are ordered, bounded and non-overlapping**
    - Comment/name tag: `Property 5: Findings are ordered, bounded and non-overlapping` and `Validates: Requirements 1.6, 1.11`
    - **Validates: Requirements 1.6, 1.11, 9.6**

  - [ ]* 4.6 Write property test for variation selector round trip
    - File: `test/property-8-variation-roundtrip.test.ts`
    - **Property 8: Variation selector round trip**
    - Comment/name tag: `Property 8: Variation selector round trip` and `Validates: Requirements 1.1, 1.10`
    - **Validates: Requirements 1.1, 1.10**

  - [ ]* 4.7 Write property test for deterministic severity mapping
    - File: `test/property-9-severity.test.ts`
    - **Property 9: Severity mapping is deterministic**
    - Comment/name tag: `Property 9: Severity mapping is deterministic` and `Validates: Requirements 1.8, 1.9`
    - **Validates: Requirements 1.8, 1.9**

- [ ] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement `sanitize` and add sanitize property tests
  - [ ] 6.1 Create `src/sanitize.ts` and export it from `src/index.ts`
    - Call `scan(text)` once; remove every code unit inside a Hidden_Finding span in a single pass; keep homoglyph spans unchanged
    - Return `{ clean, removed }` where `removed` is exactly the `scan(text)` result, with offsets relative to the original text
    - _Requirements: 1.5, 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 6.2 Write property test for sanitize completeness and idempotence
    - File: `test/property-3-sanitize-idempotent.test.ts`
    - **Property 3: Sanitize removes all hidden findings and is idempotent**
    - Comment/name tag: `Property 3: Sanitize removes all hidden findings and is idempotent` and `Validates: Requirements 1.5, 6.1, 6.2`
    - **Validates: Requirements 1.5, 6.1, 6.2, 9.4**

  - [ ]* 6.3 Write property test for visible character preservation
    - File: `test/property-4-visible-preserved.test.ts`
    - **Property 4: Sanitize preserves visible characters**
    - Comment/name tag: `Property 4: Sanitize preserves visible characters` and `Validates: Requirements 6.1`
    - **Validates: Requirements 6.1, 9.5**

  - [ ]* 6.4 Write property test for removed list matching scan
    - File: `test/property-6-removed-matches-scan.test.ts`
    - **Property 6: Sanitize's removed list matches scan exactly**
    - Comment/name tag: `Property 6: Sanitize's removed list matches scan exactly` and `Validates: Requirements 6.3, 6.4`
    - **Validates: Requirements 6.3, 6.4**

  - [ ]* 6.5 Write property test for homoglyph round trip
    - File: `test/property-7-homoglyph-roundtrip.test.ts`
    - **Property 7: Homoglyph round trip**
    - Comment/name tag: `Property 7: Homoglyph round trip` and `Validates: Requirements 1.3, 6.3`
    - **Validates: Requirements 1.3, 6.3**

- [ ] 7. Add unit and performance tests
  - [ ]* 7.1 Write unit test for detection before normalization
    - File: `test/normalization.test.ts`
    - Use a crafted string where NFC/NFKC would alter code points, and assert the Hidden_Character run is still found
    - _Requirements: 1.4, 9.8_

  - [ ]* 7.2 Write unit tests for surrogate handling
    - File: `test/surrogates.test.ts`
    - Cover a lone high surrogate, a lone low surrogate, and a Hidden_Character between a high and a low surrogate; assert `sanitize` does not reassemble a valid pair that was not in the input
    - _Requirements: 1.5, 9.8_

  - [ ]* 7.3 Write performance test for 1 MB input
    - File: `test/performance.test.ts`
    - Scan a generated 1 MB string and assert wall-clock time is under 200 ms
    - _Requirements: 1.7, 9.8_

  - [ ]* 7.4 Write no-network test
    - File: `test/no-network.test.ts`
    - Spy on `fetch` and Node `http`/`https` across a representative input set; assert zero calls for `scan` and `sanitize`
    - _Requirements: 1.12, 6.5_

  - [ ]* 7.5 Write empty-string test
    - File: `test/empty-input.test.ts`
    - Assert `scan('')` is `[]` and `sanitize('')` is `{ clean: '', removed: [] }`
    - _Requirements: 1.13, 6.1_

- [ ] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional per the workflow, but requirement 9 expects the property tests to exist; run them before treating the scanner as done
- Every property test uses fast-check with at least 100 runs (`numRuns: 100` or higher) and carries its `Property <n>` / `Validates: Requirements` tag
- Scope is limited to `packages/scanner-core`; `apps/web`, `packages/cli` and `packages/mcp` stay untouched
- Each task references specific requirements for traceability

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["4.1", "4.2"] },
    { "id": 3, "tasks": ["4.3", "4.4", "4.5", "4.6", "4.7"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3", "6.4", "6.5", "7.1", "7.2", "7.3", "7.4", "7.5"] },
    { "id": 7, "tasks": ["8"] }
  ]
}
```
