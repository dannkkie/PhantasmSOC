# PhantasmSOC

Finds invisible Unicode instructions hidden in files that AI coding agents trust (steering files, skills, MCP configs) and removes them.

Status: scaffold only. No features yet.

## Layout

- `packages/scanner-core`: pure detection and sanitizing logic
- `packages/cli`: command-line interface
- `packages/mcp`: MCP server
- `apps/web`: Vite + TypeScript web UI

## Development

```
bun install
bun run test
```

## License

MIT