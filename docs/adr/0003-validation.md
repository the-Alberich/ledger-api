# ADR 0003: Input Validation Strategy

**Status:** Accepted

## Context

The API receives JSON request bodies that must be validated before processing. Options considered:

- **Zod** — TypeScript-first schema validation library; parses and transforms input, infers static types
- **Manual guards** — hand-written `if`/`throw` checks; no additional dependency
- **Minimal** — validate only the critical business rule (balanced entries), trust all other inputs

## Decision

Use **Zod** schemas for all request body validation.

The primary reasons:

1. **Parse, don't validate.** Zod transforms raw input into a typed, safe value. After `safeParse`, downstream code can trust its types without defensive checks.
2. **Schemas as documentation.** The Zod schema for each endpoint is a precise, machine-readable description of the API contract. It communicates intent more clearly than scattered `if` statements.
3. **Consistent error shape.** Zod's structured error output makes it straightforward to return uniform `{ error: "..." }` responses without custom error-building logic.
4. **Type inference.** `z.infer<typeof Schema>` produces the TypeScript type automatically, keeping the schema and the type in sync without duplication.

Manual guards would work but scatter validation logic and require separate TypeScript type definitions. Minimal validation would leave the API brittle and is inconsistent with the assessment's emphasis on correctness and technical depth.

## Consequences

- Adds `zod` as a production dependency.
- All request body types (`CreateAccountInput`, `CreateTransactionInput`) are inferred from schemas, ensuring schema and type cannot diverge.
- Zod's `safeParse` is used (not `parse`) so errors are handled explicitly rather than thrown as exceptions.
