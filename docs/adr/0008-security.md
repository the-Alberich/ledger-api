# ADR 0008 — Security

**Status:** Accepted

---

## Context

A financial API handles sensitive data and executes mutations with real monetary consequences. Security concerns must be identified and either mitigated or explicitly accepted as out of scope. This ADR inventories the security surface of this implementation, documents the decisions made at each point, and identifies what would need to be added before production deployment.

---

## Decisions

### 1. No authentication or authorization

**Decision:** All endpoints are unauthenticated and open.

**Rationale:** The spec defines no authentication mechanism. Imposing one (API keys, JWT, OAuth) would require inventing requirements — wrong for a spec-compliant implementation and hard to defend in review.

**Production consequence:** Before any real deployment, every endpoint needs an authentication layer. The right mechanism depends on the caller model: service-to-service suggests mutual TLS or a shared secret; user-facing clients suggest JWT or OAuth 2.0.

---

### 2. Injection surface

**Decision:** No explicit sanitization. Defense comes from storage-layer design and ID format.

**In-memory storage:** `Map.get(key)` performs a `SameValueZero` equality check — there is no query parser to subvert. Arbitrary characters in an ID, name, or amount field cannot cause injection at the storage layer.

**UUID mode (default):** UUIDs consist solely of hex digits and hyphens. None of SQL's special characters (`'`, `;`, `--`, `/*`) can appear in a UUID. This means that even a future developer who naïvely string-interpolates an ID into a SQL query cannot introduce SQL injection through ID fields in UUID mode. The format constraint provides implicit injection protection as a secondary benefit — not the primary defense (parameterized queries always must be), but a meaningful layer.

**`any` mode:** Accepts arbitrary strings. A value like `"'; DROP TABLE accounts; --"` is valid input. If a SQL backend is added while `any` mode is active and queries are not parameterized, SQL injection is a real risk. The ADR for configuration (0007) documents this explicitly. The mitigation when adding a SQL backend is parameterized queries or an ORM — not restricting `any` mode or sanitizing input, because sanitization is an unreliable defense against injection.

**Log injection:** Error response messages echo user-supplied IDs (e.g. `Account 'foo' not found`). A crafted ID containing newlines or ANSI escape sequences can pollute structured log output. In production, a structured logging library (e.g. `pino`) that serializes fields independently eliminates this vector entirely; raw string interpolation into logs does not.

---

### 3. Input validation

**Decision:** Validate all inputs at the schema boundary using Zod; reject early with `400`.

Zod schemas enforce:
- Type correctness (numbers, strings, enums)
- Direction must be `"debit"` or `"credit"` — an enum, not a free string
- Amount must be positive and within the `$90 trillion` cap
- ID format in UUID mode
- Minimum two entries per transaction
- Non-negative initial balance

Express's `express.json()` middleware imposes a **100 kb default body size limit**, providing a baseline against oversized payloads without additional configuration.

Malformed JSON is caught by the centralized error handler and returns `400` rather than a 500 stack trace.

---

### 4. No rate limiting

**Decision:** No rate limiting is implemented.

**Rationale:** Out of scope for an in-memory prototype. Rate limiting requires persistent state (request counts per IP or API key) that doesn't fit the in-memory constraint.

**Consequence:** An attacker can create accounts and transactions without bound, eventually exhausting the process's heap. In production, rate limiting belongs at the API gateway or reverse proxy layer (e.g. nginx `limit_req`, Cloudflare, AWS API Gateway throttling) rather than in application code — this keeps the concern out of the application and applies it consistently across all routes without per-route implementation.

---

### 5. ID enumeration

**Decision:** No anti-enumeration controls beyond UUID search space.

In UUID mode, the search space for v4 UUIDs is ~2¹²² (122 random bits). Guessing an existing account ID by trial is computationally impractical. In `any` mode with short human-readable IDs (e.g. `"account-1"`), enumeration is trivial — an unauthenticated caller can walk sequential IDs and retrieve any account's balance. This is the documented tradeoff of `any` mode (ADR 0007); the correct mitigation is authentication, not a change to the ID format.

---

### 6. Error response envelope

**Decision:** All error responses return `{ "error": "human-readable message" }` only. Stack traces and internal state are never included.

The centralized error handler (`app.ts`) catches `AppError` subclasses and returns a clean envelope. The fallback `500` handler returns `{ "error": "Internal server error" }` — no exception details, no file paths, no stack frames. Information disclosure through error responses is a common vulnerability; a flat, typed error envelope closes that surface.

---

### 7. No TLS

**Decision:** The server binds plain HTTP.

**Rationale:** TLS termination belongs at the infrastructure layer (reverse proxy, load balancer) in production. Implementing TLS in application code is non-standard for Node.js services and couples a deployment concern to the application.

**Production consequence:** Run behind nginx, Caddy, or a cloud load balancer that terminates TLS. All financial data (amounts, account IDs) is in plaintext on the wire without it.

---

### 8. CORS

**Decision:** No CORS headers are set.

Browsers enforce the same-origin policy: without explicit `Access-Control-Allow-Origin` headers, cross-origin requests from browser JavaScript are blocked. For a backend-to-backend API (server → server), CORS is irrelevant — non-browser clients are not subject to the same-origin policy.

If a browser-based client needs to call this API directly, an explicit CORS configuration should be added (e.g. the `cors` npm package) with an allowlist of permitted origins. A wildcard (`*`) is inappropriate for an authenticated financial API.

---

## Summary

| Concern | Status | Notes |
|---------|--------|-------|
| Authentication | Absent | Out of scope; required before production |
| SQL injection | N/A (in-memory) | UUID mode provides implicit protection; `any` mode requires parameterized queries on migration |
| Log injection | Partially mitigated | UUID mode; structured logging library eliminates it completely |
| Input validation | In place | Zod schemas, 100 kb body limit, enum enforcement |
| Rate limiting | Absent | Delegate to gateway/proxy layer in production |
| ID enumeration | Mitigated in UUID mode | `any` mode requires authentication to mitigate |
| Stack trace disclosure | Mitigated | Clean error envelope throughout |
| TLS | Absent | Delegate to reverse proxy in production |
| CORS | Not configured | Correct for backend API; add allowlist if browser client needed |
