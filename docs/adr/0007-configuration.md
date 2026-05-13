# ADR 0007 — Configuration

**Status:** Accepted

---

## Context

A production API needs external configuration for concerns that vary by environment: port, feature flags, integration targets, and so on. Hardcoding these values makes the service brittle and untestable across environments. At the same time, overengineering the configuration layer for a small API creates unnecessary complexity.

Two specific questions drove this decision:

1. **How should configuration be loaded?** Many patterns exist: environment variables, config files (JSON/YAML/TOML), CLI flags, secrets managers, and combinations thereof.

2. **Should ID format validation be configurable?** The challenge spec allows clients to supply IDs but does not mandate UUID format. UUIDs are a sensible default (collision-resistant, no injection surface), but a future caller — or a test harness — may prefer opaque strings like `"account-checking"` or `"txn-001"`. The right format is an operator decision, not a schema constant.

---

## Decision

### Configuration loading

Use **environment variables** as the sole configuration mechanism for this project, loaded via `dotenv` (`.env` file in development, real env vars in production). A `.env.example` file documents all supported variables with comments.

The general preference for multi-environment systems is a **waterfall**:

```
CLI flags → environment variables → config file → hardcoded default
```

Each layer overrides everything below it; the hardcoded default is the last resort. For this project, only environment variables and hardcoded defaults are implemented — `dotenv` bridges the two by populating `process.env` from a `.env` file before the application reads it. The waterfall layers above are documented here so that adding CLI flags or a config file later follows the established precedence order.

Configuration is loaded once at module import time in `src/config.ts`, which exports a typed `config` object. `src/index.ts` logs the effective configuration (value + source) at startup to aid debugging. Sensitive values (credentials, secrets) should be masked in that log if added in future; none exist currently.

### ID validation mode

Introduce an `ID_VALIDATION` environment variable with two modes:

| Value | Behaviour |
|-------|-----------|
| `uuid` (default) | All client-supplied IDs — in request bodies and URL path parameters — must be valid UUIDs. Non-conforming values return `400`. |
| `any` | Any non-empty string up to 255 characters is accepted as an ID. |

The same mode applies to all ID fields: `id` in POST bodies, `account_id` references in transaction entries, and `:id` path parameters on GET routes. Consistency prevents a class of bugs where the body accepts a non-UUID but the path param rejects it, making the resource unreachable after creation.

**Why 255 characters as the upper bound for `any` mode?**
- Prevents memory abuse from arbitrarily long keys in the in-memory Maps.
- Aligns with the conventional `VARCHAR(255)` limit used in most relational databases, so the constraint survives a migration to persistent storage without a schema change.
- Provides a clear, enforceable contract for clients rather than an unbounded "any string".

**Why not validate ID format more strictly in `any` mode?** The spec provides no format requirements beyond existence. Imposing a regex (e.g. slug format) would be speculation. Length is the one principled bound we can derive from real constraints.

---

## Consequences

- `src/config.ts` is the single source of truth for runtime configuration; all other modules import from it.
- `ID_VALIDATION=any` is intentionally opt-in. The default (`uuid`) is the safer choice: UUIDs are collision-resistant and have no path-traversal or injection surface. Permissive mode is available for integration partners or test environments that use human-readable IDs.
- Startup logs (`Config: PORT=5000 (default), ID_VALIDATION=uuid (default)`) make misconfiguration diagnosable without a debugger.
- Client-supplied IDs carry an inherent security consideration: a client that can choose its own ID can probe for collisions or attempt to guess existing IDs. In UUID mode, the search space (~2¹²² for v4) makes this impractical. In `any` mode, the operator accepts that risk. This is documented, not mitigated, because the right mitigation (authentication, rate limiting) is outside the scope of this challenge.
