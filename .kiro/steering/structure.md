---
inclusion: always
---

# Structure

- `packages/scanner-core`: pure detection and sanitizing logic. Every other package depends on it.
- `packages/cli`: command-line interface over scanner-core.
- `packages/mcp`: MCP server over scanner-core.
- `apps/web`: Vite + TypeScript web UI over scanner-core.
- `.kiro/steering`: workspace steering files.
- Package names use the `@phantasmsoc/` scope. Packages depend on each other with `workspace:*`.
- Tests live in each package's `test/` directory as `*.test.ts`.