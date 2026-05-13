# ADR 0001: HTTP Framework Selection

**Status:** Accepted

## Context

The assessment requires a Node.js/TypeScript REST API. Several framework options were considered:

- **Express** — mature, widely adopted, extensive ecosystem, familiar to most engineers
- **Hono** — modern TypeScript-native framework with built-in Zod middleware, isomorphic runtime support
- **Fastify** — schema-first, high-performance, strong TypeScript support
- **Bare Node `http`** — no framework, full control but high boilerplate

Performance is not a meaningful differentiator here: the API is backed by in-memory storage, will serve low request volumes, and is not being benchmarked. All options would perform acceptably.

## Decision

Use **Express**.

The primary reasons:

1. **Familiarity under extension pressure.** The submission will be discussed and extended during the interview. Express is well-understood; extending an unfamiliar framework under time pressure introduces unnecessary risk.
2. **Evaluator legibility.** Express is the most widely known Node.js framework. Reviewers can read and reason about it without any context-switching.
3. **Ecosystem coverage.** The `express` + `@types/express` combination has thorough type coverage and a massive body of examples.

Hono is a genuinely strong choice and would demonstrate current ecosystem awareness, but the ergonomic advantages (native TS types, built-in Zod middleware) are marginal given the scope of this project.

## Consequences

- Adds `express` and `@types/express` as dependencies.
- Request/response types require the `@types/express` shim rather than native TypeScript types.
- No framework lock-in concern given the in-memory, single-process scope of this project.
