---
inclusion: always
---

# Product

PhantasmSOC finds invisible Unicode instructions hidden in files that AI coding agents trust, and removes them.

- Targets: steering files, skills, MCP configs, and similar agent-readable files.
- Threat: characters such as zero-width, bidi controls, and Unicode tag characters can carry instructions a human reviewer cannot see.
- Outputs: a list of Findings (location, code point, category) and a sanitized copy of the file.
- Surfaces: CLI, MCP server, and a web UI.