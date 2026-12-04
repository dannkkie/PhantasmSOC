# Requirements Document

## Introduction

The Scanner feature is the pure TypeScript package `packages/scanner-core`. The package detects and decodes invisible or deceptive Unicode content in text that AI coding agents trust, and removes the hidden content. The web app, CLI, MCP server and Kiro hook consume the package, so all of them give the same answer.

This spec covers only the core functions `scan` and `sanitize`. The exorcism screen, the diff view, the re-scan display, the copyable TypeScript and Python sanitizer, and the Bedrock Guardrails configuration belong to the `web-ui` spec.

Requirement numbering follows `docs/plan.md`: Requirement 1 (Scanner) and Requirement 6 (Exorcism, core functions). Criteria 1.1 to 1.7 and 6.1 keep the plan's numbers so that property tests can be tagged with them. Criteria with higher numbers add detail from the clarification round. In this spec, criterion 6.1 covers only the sanitizer core function and not the diff or the re-scan screen of the plan.

Public interface:

```ts
type Finding = {
  type: 'tag' | 'zero-width' | 'bidi' | 'variation' | 'homoglyph' | 'surrogate';
  start: number;        // code point offset
  end: number;          // exclusive code point offset
  decoded?: string;     // for tag, variation and homoglyph findings
  severity: 'info' | 'warn' | 'critical';
};

scan(text: string): Finding[]
sanitize(text: string): { clean: string; removed: Finding[] }
```

## Glossary

- **Scanner**: The `scan` function of `packages/scanner-core`.
- **Sanitizer**: The `sanitize` function of `packages/scanner-core`.
- **Finding**: A record with type, start offset, end offset, optional decoded text and severity, as defined in the interface above.
- **Code_Point_Offset**: A zero-based index counted in Unicode code points of the raw input. A lone surrogate code unit counts as one code point.
- **Hidden_Character**: A code point in U+E0000 to U+E007F (tag), U+200B to U+200D, U+2060 or U+FEFF (zero-width), U+202A to U+202E or U+2066 to U+2069 (bidi), U+FE00 to U+FE0F or U+E0100 to U+E01EF (variation), or an unpaired surrogate code unit.
- **Hidden_Finding**: A Finding whose type is `tag`, `zero-width`, `bidi`, `variation` or `surrogate`. A Finding of type `homoglyph` is not a Hidden_Finding.
- **Run**: A maximal sequence of consecutive Hidden_Characters of the same Finding type.
- **Tag_Run**: A Run of type `tag`.
- **Visible_Character**: Any code point that is not a Hidden_Character.
- **Homoglyph_Word**: A maximal sequence of consecutive Unicode letters that contains at least one Latin letter and at least one character listed in the Lookalike_Table.
- **Lookalike_Table**: The built-in mapping from Cyrillic and Greek letters to the Latin letters that they resemble. The table is part of `packages/scanner-core`.
- **Latin_Spelling**: The Homoglyph_Word with every Lookalike_Table character replaced by its mapped Latin letter.
- **Raw_Input**: The string passed to `scan` or `sanitize`, before any Unicode normalization.
- **Property_Test**: A fast-check test run through vitest, tagged with the requirement numbers that the test validates.

## Requirements

### Requirement 1: Scanner

**User Story:** As a developer, I want hidden characters found and decoded, so that I can read what my agent reads.

#### Acceptance Criteria

1. WHEN text is scanned, THE Scanner SHALL iterate by code point and report a Finding for each Run located in U+E0000 to U+E007F, U+200B to U+200D, U+2060, U+FEFF, U+202A to U+202E, U+2066 to U+2069, U+FE00 to U+FE0F or U+E0100 to U+E01EF, and for each unpaired or interleaved surrogate code unit.
2. WHEN a Tag_Run is found, THE Scanner SHALL decode the Tag_Run to ASCII text by subtracting 0xE0000 from each code point and SHALL report the decoded string in the `decoded` field of the Finding.
3. WHEN a Homoglyph_Word is found, THE Scanner SHALL report a Finding of type `homoglyph` whose `decoded` field holds the Latin_Spelling and whose start and end offsets span the Homoglyph_Word.
4. THE Scanner SHALL run detection on the Raw_Input before any Unicode normalization.
5. WHEN Raw_Input contains unpaired or interleaved surrogates, THE Sanitizer SHALL remove the surrogates together with all other Hidden_Characters in one pass, so that joining the remaining code units produces no new Hidden_Character.
6. THE Scanner SHALL return each Finding with type, start offset, end offset, decoded text where defined, and severity.
7. WHEN the Scanner scans 1 MB of text, THE Scanner SHALL complete within 200 ms.
8. THE Scanner SHALL assign severity `critical` to Findings of type `tag` and `bidi`, severity `warn` to Findings of type `variation`, `homoglyph`, `surrogate` and `zero-width`, with the exception defined in criterion 1.9.
9. WHEN a Run of type `zero-width` consists of exactly one U+FEFF at Code_Point_Offset 0, THE Scanner SHALL assign severity `info` to the Finding.
10. WHEN a Run of type `variation` is found and every selector in the Run maps to a printable ASCII byte value, THE Scanner SHALL report the decoded ASCII string in the `decoded` field, where U+FE00 to U+FE0F map to byte values 0 to 15 and U+E0100 to U+E01EF map to byte values 16 to 255.
11. THE Scanner SHALL return Findings in ascending order of start offset, with each start offset lower than its end offset, each end offset not greater than the length of Raw_Input in code points, and no two Findings overlapping.
12. THE Scanner SHALL make no network request while scanning.
13. WHEN Raw_Input contains no Hidden_Character and no Homoglyph_Word, THE Scanner SHALL return an empty array.

### Requirement 6: Exorcism core functions

**User Story:** As a developer, I want a fix I can apply, so that detection leads to remediation.

#### Acceptance Criteria

1. WHEN `sanitize` is called, THE Sanitizer SHALL return `clean` as the Raw_Input with every Hidden_Character removed and every Visible_Character kept unchanged and in its original order, such that scanning `clean` yields zero Hidden_Findings.
2. WHEN `sanitize` is applied to its own `clean` output, THE Sanitizer SHALL return the same `clean` string.
3. WHEN Raw_Input contains a Homoglyph_Word, THE Sanitizer SHALL leave the Homoglyph_Word unchanged in `clean` and SHALL include the homoglyph Finding in `removed`.
4. THE Sanitizer SHALL return in `removed` every Finding that the Scanner reports for the Raw_Input, with offsets relative to the Raw_Input.
5. THE Sanitizer SHALL make no network request while sanitizing.

### Requirement 9: Property-based and unit tests

**User Story:** As a developer, I want property-based tests with traceable requirement tags, so that the scanner correctness is checked against thousands of generated inputs.

#### Acceptance Criteria

1. THE Property_Test suite SHALL use the `fast-check` dependency already declared in the root `package.json` and SHALL run through vitest.
2. THE Property_Test suite SHALL include Property 1 (round trip), tagged with requirements 1.1 and 1.2: for any ASCII string hidden as a Tag_Run in any carrier text of Visible_Characters, the Scanner decodes the same string.
3. THE Property_Test suite SHALL include Property 2 (no false positives), tagged with requirement 1.1: text built only from Visible_Characters that are not in the Lookalike_Table yields zero Findings.
4. THE Property_Test suite SHALL include Property 3, tagged with requirements 1.5 and 6.1: for any input, scanning the output of `sanitize` yields zero Hidden_Findings, and sanitizing twice equals sanitizing once. Zero Hidden_Findings means zero Findings of type `tag`, `zero-width`, `bidi`, `variation` and `surrogate`; homoglyph Findings may remain.
5. THE Property_Test suite SHALL include Property 4, tagged with requirement 6.1: sanitizing never changes a Visible_Character, so the sequence of Visible_Characters of `clean` equals the sequence of Visible_Characters of the input.
6. THE Property_Test suite SHALL include Property 5, tagged with requirement 1.6: Findings never overlap and always lie within the input.
7. THE Property_Test suite SHALL write each tag in the test name or comment in the form `Property <n>: <title>` with `Validates: Requirements <numbers>`.
8. THE unit and performance test suite SHALL cover criteria 1.4, 1.5 and 1.7, including a lone-surrogate case, a surrogate pair that would be formed by removing a Hidden_Character between a high and a low surrogate, and a 1 MB timing check.
