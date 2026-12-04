# Design Document

## Overview

`packages/scanner-core` is a pure TypeScript package with no DOM and no network access. It exposes two functions, `scan` and `sanitize`, that detect and remove invisible or deceptive Unicode content from text. The web app, CLI, MCP server and Kiro hook all call these two functions directly, so every surface gives the same answer for the same input.

The package does one pass of code-point-level analysis over the raw, unnormalized input, classifies runs of adjacent special code points into typed Findings, and separately scans for homoglyph words using letter-by-letter substitution against a built-in lookalike table.

## Architecture

```
scan(text) ─────────► [1] code point walk ─────────► [2] run detection ─────────► Finding[]
                                   │                         │
                                   │                         └─► severity assignment
                                   │
                                   └─► [3] homoglyph word scan (independent pass)

sanitize(text) ───────► scan(text) ───────► [4] filter Hidden_Findings ───────► clean, removed
```

The package is organized as four internal modules behind the single public entry point:

| Module | Responsibility |
| --- | --- |
| `codepoints.ts` | Decode the raw UTF-16 string into an array of `{ codePoint, codeUnitStart, isLoneSurrogate }` records without using string iteration that would coalesce or reject lone surrogates |
| `ranges.ts` | Pure range tables and classification: given a code point, return its `Hidden_Character` type (`tag`, `zero-width`, `bidi`, `variation`, `surrogate`) or `undefined` |
| `runs.ts` | Walk the classified code points and merge maximal adjacent same-type runs into `Finding` objects; decode `tag` and `variation` runs; assign severity |
| `homoglyph.ts` | Built-in Lookalike_Table; scan for maximal letter sequences containing at least one Latin letter and at least one lookalike letter, and build the `Latin_Spelling` |
| `sanitize.ts` | Call `scan`, remove the code units behind every Hidden_Finding, return `clean` and `removed` |
| `index.ts` | Public exports: `Finding`, `scan`, `sanitize` |

No module performs Unicode normalization (`String.prototype.normalize`) anywhere in the detection path, satisfying criterion 1.4.

## Components and Interfaces

Public interface, unchanged from the plan and from requirements.md:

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

### Code point walk

`text` is UTF-16. Iterating with `for...of` or `Array.from` on a raw string would pair up valid surrogate pairs automatically but also silently replace lone/unpaired surrogates with U+FFFD on some engines, and would not let the scanner tell a lone surrogate apart from a valid astral code point. The walk instead reads UTF-16 code units directly:

- A unit in 0xD800–0xDBFF followed by a unit in 0xDC00–0xDFFF combines into one astral code point (counts as one Code_Point_Offset, used for tag/variation ranges above the BMP).
- A high surrogate unit not followed by a matching low surrogate, or a low surrogate unit not preceded by a matching high surrogate, is a lone/interleaved surrogate: it is classified as its own code point with `Hidden_Character` type `surrogate`.

### Range classification (`ranges.ts`)

| Type | Code point ranges |
| --- | --- |
| `tag` | U+E0000–U+E007F |
| `zero-width` | U+200B–U+200D, U+2060, U+FEFF |
| `bidi` | U+202A–U+202E, U+2066–U+2069 |
| `variation` | U+FE00–U+FE0F, U+E0100–U+E01EF |
| `surrogate` | lone/interleaved surrogate code units, as detected in the code point walk |

### Run detection and decoding (`runs.ts`)

Adjacent code points of the same `Hidden_Character` type are merged into one `Finding`, with `start`/`end` as Code_Point_Offsets.

- **Tag run**: decoded by subtracting `0xE0000` from each code point to get an ASCII byte, joined into `decoded` (criterion 1.2).
- **Variation run**: if every selector in the run maps to a printable ASCII byte (U+FE00–U+FE0F → 0–15, U+E0100–U+E01EF → 16–255, and the resulting byte is printable ASCII), the run is decoded the same way into `decoded` (criterion 1.10). Otherwise `decoded` is omitted.
- **Zero-width, bidi, surrogate runs**: no `decoded` field.

### Severity assignment

Applied per Finding after run detection:

| Finding type | Severity | Exception |
| --- | --- | --- |
| `tag` | `critical` | — |
| `bidi` | `critical` | — |
| `variation` | `warn` | — |
| `homoglyph` | `warn` | — |
| `surrogate` | `warn` | — |
| `zero-width` | `warn` | a run of exactly one U+FEFF at Code_Point_Offset 0 is `info` |

### Homoglyph detection (`homoglyph.ts`)

A separate pass over the code points identifies maximal runs of Unicode letters (any script). For each such run, if it contains at least one Latin letter and at least one character present in the Lookalike_Table, it is a `Homoglyph_Word`. The Finding's `start`/`end` span the whole word; `decoded` holds the `Latin_Spelling`, built by replacing every Lookalike_Table character with its mapped Latin letter and leaving existing Latin letters unchanged.

The Lookalike_Table is a static `Record<string, string>` mapping individual Cyrillic and Greek code points to the single Latin letter they visually resemble (e.g. Cyrillic а U+0430 → `a`, Greek ο U+03BF → `o`). It ships inside the package so the CLI, MCP server and web app all use the identical mapping.

### Finding ordering

After both passes, all Findings (hidden-character Findings and homoglyph Findings) are merged and sorted ascending by `start`, satisfying criterion 1.11. Hidden-character runs and homoglyph words cannot overlap by construction, since a homoglyph word is built only from letters and excludes the code point ranges used for hidden characters.

### Sanitize (`sanitize.ts`)

1. Call `scan(text)` once.
2. Partition the result into `Hidden_Findings` (`type` is `tag`, `zero-width`, `bidi`, `variation` or `surrogate`) and homoglyph Findings.
3. Build `clean` by walking the code units of `text` and omitting every code unit that falls inside the span of a Hidden_Finding; code units inside a homoglyph Finding's span are kept unchanged, since homoglyph letters are Visible_Characters.
4. `removed` is exactly the array returned by `scan(text)` in step 1 (criterion 6.4), with offsets relative to the original `text`, not `clean`.

Because `clean` is built by deleting whole runs in one pass over the already-classified code points (not by re-running detection and deleting iteratively), removing a Hidden_Character never creates a new adjacency that forms a new Hidden_Character: the surviving code units are exactly the original Visible_Characters plus unchanged homoglyph letters, in their original relative order (criterion 1.5, 6.1).

## Data Models

`Finding` is the only data model, defined above. It is a plain, serializable object (no classes, no methods) so it can cross the MCP stdio boundary and the Kiro hook's JSON output unchanged.

`sanitize`'s return value `{ clean: string; removed: Finding[] }` is likewise a plain object.

## Error Handling

- `scan` and `sanitize` accept any `string`, including the empty string, and never throw for malformed UTF-16 (lone surrogates are handled explicitly as described above, not rejected).
- Neither function performs I/O, so there are no I/O errors to handle; this is enforced by code review and a unit test that spies on `fetch`/`http` and asserts zero calls across a representative input set (criteria 1.12, 6.5).
- Inputs are not size-limited by the package itself; the 1 MB / 200 ms budget (criterion 1.7) is verified by a dedicated performance test, not by runtime guards, so the function's behavior stays pure and total.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Tag run round trip

For any ASCII string embedded as a Tag_Run inside any carrier text built from Visible_Characters, scanning the carrier text produces a Finding of type `tag` whose `decoded` field equals the original ASCII string.

**Validates: Requirements 1.1, 1.2**

### Property 2: No false positives

For any text built only from Visible_Characters that do not appear in the Lookalike_Table, `scan` returns an empty array.

**Validates: Requirements 1.1, 1.13**

### Property 3: Sanitize removes all hidden findings and is idempotent

For any input text, scanning the `clean` output of `sanitize` yields zero Findings of type `tag`, `zero-width`, `bidi`, `variation` or `surrogate`, and applying `sanitize` to that `clean` output returns the same `clean` string.

**Validates: Requirements 1.5, 6.1, 6.2**

### Property 4: Sanitize preserves visible characters

For any input text, the sequence of Visible_Characters in `sanitize(text).clean`, read in order, equals the sequence of Visible_Characters in the original input, read in order.

**Validates: Requirements 6.1**

### Property 5: Findings are ordered, bounded and non-overlapping

For any input text, the array returned by `scan` is sorted by ascending `start`, every Finding has `start < end` and `end` not greater than the code point length of the input, and no two Findings' `[start, end)` spans overlap.

**Validates: Requirements 1.6, 1.11**

### Property 6: Sanitize's removed list matches scan exactly

For any input text, `sanitize(text).removed` is deep-equal to `scan(text)`, including offsets relative to the original input.

**Validates: Requirements 6.3, 6.4**

### Property 7: Homoglyph round trip

For any Latin word and any substitution of one or more of its letters with their Lookalike_Table equivalents, scanning the substituted word produces a Finding of type `homoglyph` whose `decoded` field equals the original Latin word and whose span covers the whole substituted word; sanitizing the text leaves the substituted word unchanged in `clean`.

**Validates: Requirements 1.3, 6.3**

### Property 8: Variation selector round trip

For any printable-ASCII string, encoding it as a run of variation selectors using the byte mapping (U+FE00–U+FE0F → 0–15, U+E0100–U+E01EF → 16–255) and embedding that run in carrier text produces, on scan, a Finding of type `variation` whose `decoded` field equals the original string.

**Validates: Requirements 1.1, 1.10**

### Property 9: Severity mapping is deterministic

For any Finding returned by `scan`, its `severity` equals `critical` if its type is `tag` or `bidi`, `warn` if its type is `variation`, `homoglyph` or `surrogate`, and `warn` if its type is `zero-width` unless the Finding is a single U+FEFF at Code_Point_Offset 0, in which case `severity` is `info`.

**Validates: Requirements 1.8, 1.9**

## Testing Strategy

**Property-based tests** (fast-check, run through vitest, minimum 100 iterations each, named `Property <n>: <title>` with a `Validates: Requirements <numbers>` comment):

- Properties 1–9 above, implemented directly against the prework and property reflection in this document.

**Unit and example tests:**

- Criterion 1.4: a crafted string where NFC/NFKC normalization would combine or alter code points such that a Hidden_Character run would be destroyed or mis-detected if normalization ran first; assert detection still finds it.
- Criterion 1.7: scan a generated 1 MB string and assert wall-clock time is under 200 ms.
- Criteria 1.12, 6.5: spy on `fetch` and Node's `http`/`https` modules across a representative input set and assert zero calls for both `scan` and `sanitize`.
- A lone-surrogate case, and a surrogate pair that would be formed by removing a Hidden_Character sitting between a high and a low surrogate (the case from the AWS Unicode-smuggling blog post), asserting `sanitize` does not reassemble a valid pair that wasn't in the original input.
- Empty string input to both `scan` and `sanitize`.

These unit tests cover specific edge cases and integration points; the property tests cover the universal behavior across the full input space, per the dual testing approach.
