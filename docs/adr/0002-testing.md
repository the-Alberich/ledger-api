# ADR 0002: Test Runner Selection

**Status:** Accepted

## Context

The project requires a test runner for unit and integration tests. Two primary options were considered:

- **Jest** — the long-standing industry standard for Node.js testing; widely recognized
- **Vitest** — a modern test runner with a Jest-compatible API built for Vite-based and ESM/TypeScript-native projects

## Decision

Use **Vitest**.

The primary reasons:

1. **Zero TypeScript configuration.** Jest requires `ts-jest` or `babel-jest` to transform TypeScript, plus additional ESM configuration. Vitest handles both natively with no additional setup.
2. **Jest-compatible API.** Vitest uses the same `describe` / `it` / `expect` surface as Jest. Any engineer familiar with Jest will read Vitest tests without friction.
3. **Reduced project complexity.** Fewer dev dependencies, no transform configuration, and a simpler `vitest.config` (not even needed here).

## Consequences

- Test files look identical to Jest tests; no new API surface to learn.
- Vitest is less universally known than Jest, but its API is a superset of Jest's, making it immediately readable.
- `vitest run` executes tests once (CI mode); `vitest` runs in watch mode — consistent with Jest's `--watchAll` distinction.
