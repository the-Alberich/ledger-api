# ADR 0004: Project Structure

**Status:** Accepted

## Context

The project is small — three endpoints, ~300 lines of source — but it will be reviewed and potentially extended during subsequent technical interview. Two structural approaches were considered:

**Flat:** All source files directly under `src/`. Simple, minimal navigation overhead, appropriate for small projects.

**Layered subdirectories:** Group files by concern — `engine/` for business logic, `storage/` for persistence, `errors.ts` for HTTP error mapping.

The core question is whether subdirectories at this scale add clarity or noise.

## Decision

Use **selective layering**: introduce subdirectories only where the abstraction boundary is real and meaningful, not as boilerplate.

- **`src/engine/`** — contains pure business logic (`ledger.ts`). The name signals: this is the core of what the system does, independent of HTTP or storage concerns. A future engineer adding rules (e.g. negative balance policy, multi-currency) knows exactly where to look.

- **`src/storage/`** — contains the in-memory implementation (`memory.ts`). The directory name reflects the abstraction: storage is a replaceable concern. When a persistent backend is introduced, `storage/postgres.ts` (or similar) sits alongside `memory.ts` during the migration, making the seam explicit and the transition incremental.

- **`src/errors.ts`** — a single file, not a subdirectory. Centralizes the mapping from domain failures to HTTP status codes. Keeps route handlers free of status-code decisions and ensures a consistent response envelope. At this scale, a flat file is sufficient; a directory would be premature.

- **`src/routes/`** — conventional Express grouping; no debate.

`src/types.ts` and `src/schemas.ts` remain flat because they have no natural home in any of the above layers — they are shared infrastructure.

## Consequences

- New engineers can orient quickly: `engine/` = rules, `storage/` = persistence, `routes/` = HTTP surface.
- The `storage/` boundary makes a future database migration legible without requiring any upfront over-engineering.
- The structure is slightly more to navigate than a fully flat layout, but each added directory carries its weight.
