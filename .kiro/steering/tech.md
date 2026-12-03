---
inclusion: always
---

# Tech

- Runtime and package manager: bun (workspaces).
- Language: TypeScript, strict mode, ESM only.
- Tests: vitest for unit tests, fast-check for property tests.
- Web: Vite with plain TypeScript. No React or other UI framework.
- Run tests with `bun run test`; typecheck with `bun run typecheck`.
- Keep dependencies minimal. scanner-core has zero runtime dependencies.