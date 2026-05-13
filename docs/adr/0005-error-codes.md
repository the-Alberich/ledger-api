# ADR 0005: HTTP Error Code Strategy

**Status:** Accepted

## Context

The API must communicate several distinct failure modes to clients. Two cases prompted meaningful debate:

1. A `POST /transactions` entry references an `account_id` that does not exist.
2. A `POST /transactions` has entries whose debits and credits do not sum to the same value.

The choices made here affect how clients interpret and handle errors, and whether the API is internally consistent.

## Decision

### Unknown account_id → 404

**Case for 422 (Unprocessable Entity):** The request is structurally valid — `account_id` is a well-formed UUID and all entries are correctly typed. The failure is semantic: a reference to a non-existent resource. RFC 9110 defines 422 for requests that are syntactically correct but semantically invalid.

**Case for 404 (Not Found):** The client referenced a resource that does not exist. This is the same situation as `GET /accounts/:id` on an unknown id. 404 is more actionable: the client knows exactly what to fix. Consistency with the accounts endpoint reduces surprise.

**Decision: 404.** The resource genuinely does not exist regardless of the nesting context. Consistency across the API outweighs the semantic purity argument for 422 here.

---

### Unbalanced entries → 422

**Case for 400 (Bad Request):** The request fails to satisfy the API contract. An unbalanced transaction is categorically invalid; some argue this is no different from a missing required field.

**Case for 422 (Unprocessable Entity):** The request is structurally valid — entries are well-typed, amounts are positive, accounts exist. The failure is a domain rule (double-entry balancing), not a malformed request. RFC 9110 reserves 422 for exactly this case.

**Decision: 422.** The input is well-formed; the domain rejects it. Using 400 for both schema failures and business rule failures conflates two distinct error categories that clients may want to handle differently — e.g. a client might auto-correct a 400 (fix field names) but surface a 422 to the user as a business logic error.

---

### Full status code table

| Situation | Code | Rationale |
|-----------|------|-----------|
| Success (read) | 200 | Standard |
| Success (created) | 201 | Resource created |
| Schema / type validation failure | 400 | Malformed request |
| Resource not found | 404 | Resource does not exist |
| Duplicate account id on create | 409 | Conflict with existing resource |
| Business rule violation (unbalanced entries) | 422 | Well-formed request rejected by domain logic |

## Consequences

- Clients can distinguish schema errors (400) from business rule errors (422) and handle them differently.
- 404 on unknown `account_id` is consistent with `GET /accounts/:id`, reducing the surface area of the API contract.
- The `errors.ts` module (see ADR 0004) enforces this mapping centrally, ensuring no route handler can accidentally use the wrong code.
