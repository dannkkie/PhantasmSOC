---
inclusion: fileMatch
fileMatchPattern: "packages/scanner-core/**"
---

# Scanner rules

- Iterate by code point (`for...of` or `codePointAt`), never by UTF-16 code unit.
- Detect before any normalization. Never run NFC/NFD/NFKC/NFKD or trimming on input before scanning.
- Keep functions pure: same input, same output, no mutation of arguments, no global state.
- No network access.
- No DOM access.