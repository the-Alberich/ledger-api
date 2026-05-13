# ADR 0006: Linting and Type Checking

**Status:** Accepted

## Context

TypeScript's compiler catches type errors but not all classes of bugs. A linter operating on type information can catch additional issues — unhandled promises, unsafe `any` access, inconsistent import styles — that `tsc` alone misses. Two questions:

1. Whether to include a linter at all (not required by the challenge spec).
2. Which ruleset — minimal (recommended) vs. strict (type-checked).

## Decision

Use **TypeScript strict mode** + **ESLint with `typescript-eslint` type-checked rules**.

### TypeScript: `strict: true`

Already in `tsconfig.json`. Enables `strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`, and others. Non-negotiable baseline for any TypeScript project of consequence.

A separate `tsconfig.test.json` extends the base config and includes `tests/` so ESLint's type-aware rules can reach test files. The base `tsconfig.json` continues to exclude tests from compilation output.

### ESLint: type-checked ruleset

The `recommendedTypeChecked` preset from `typescript-eslint` requires a full TypeScript project reference, enabling rules that cannot run without type information:

| Rule | Rationale |
|------|-----------|
| `no-floating-promises` | Unhandled promise rejections are silent failures — critical in async route handlers |
| `no-explicit-any` | `any` defeats the purpose of TypeScript; forces proper typing at boundaries |
| `consistent-type-imports` | `import type` vs `import` is meaningful for tree-shaking and build tools |
| `no-unused-vars` (args: `^_`) | Catches dead code; underscore prefix convention documents intentional unused args (e.g. Express error handler's required 4th param) |
| `no-non-null-assertion` (warn) | Non-null assertions bypass type safety; warn rather than error to allow justified cases with explanatory comments |
| `no-console` (warn) | Console output should be deliberate; warn surfaces accidental debug logs |

### Test file relaxation

`no-unsafe-member-access` and `no-unsafe-assignment` are relaxed for `tests/**`. Supertest types `res.body` as `any`; exhaustive casting in every test assertion would add noise without safety benefit. The stricter rules remain enforced in `src/`.

## Alternatives considered

**Minimal ruleset (`recommended` without type-checking):** Avoids the need for `parserOptions.project` and `tsconfig.test.json`, but misses `no-floating-promises` — the most practically important rule in an async Node.js codebase. Not worth the trade-off.

**No linter:** Reduces setup overhead. Acceptable for a quick prototype, but the challenge evaluates technical depth. A configured linter signals that code quality tooling is a first-class concern, not an afterthought.

## Consequences

- `npm run check` (typecheck + lint) gives a single pre-commit gate.
- ESLint requires `parserOptions.project`, which adds a small startup cost per lint run. Acceptable at this project size.
- The one remaining warning (`no-non-null-assertion` in `routes/transactions.ts`) is intentional: the assertion is provably safe and the surrounding comment explains why. This is the correct use of `warn` — surfaces the pattern for review without blocking the build.
