# Ledger API

A double-entry accounting ledger implemented as a TypeScript/Node.js REST API.

## Setup

**Requirements:** Node.js 20+ (see `.nvmrc`)

```bash
nvm use   # if using nvm
npm install
```

## Running

**Development (with hot reload):**
```bash
npm run dev
```

**Production build:**
```bash
npm run build
npm start
```

The server listens on port `5000` by default. Override with the `PORT` environment variable.

## Docker

```bash
docker compose up --build   # build and start on port 5000
```

Environment variables can be passed at runtime:

```bash
PORT=8080 ID_VALIDATION=any docker compose up --build
```

Once running, the demo and seed scripts work against it without any changes — both target `http://localhost:5000` by default:

```bash
./scripts/curl-demo.sh
npm run seed
```

## Configuration

Copy `.env.example` to `.env` and set any overrides:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `5000` | TCP port the server listens on |
| `ID_VALIDATION` | `uuid` | ID format enforcement — `uuid` or `any` (see below) |

### ID validation modes

**`uuid` (default):** All client-supplied IDs — in request bodies (`id`, `account_id`) and URL path parameters — must be valid UUID v4 strings. Non-UUID values are rejected with `400`.

**`any`:** Any non-empty string up to 255 characters is accepted as an ID. Useful for integration partners or test harnesses that use human-readable identifiers like `"account-checking"` or `"txn-001"`:

```bash
ID_VALIDATION=any npm run dev
```

```bash
# Create an account with a human-readable ID
curl --request POST \
  --url http://localhost:5000/accounts \
  --header 'Content-Type: application/json' \
  --data '{ "id": "account-checking", "direction": "debit" }'

# Retrieve it by that same ID
curl http://localhost:5000/accounts/account-checking
```

Effective configuration (values and sources) is logged at startup.

See [`docs/adr/0007-configuration.md`](docs/adr/0007-configuration.md) for the rationale behind the configuration design and the 255-character cap.

## Demo

**`scripts/curl-demo.sh`** — walks the full happy path against a running server: health check, create two accounts, post a balanced transaction, verify both balances updated, retrieve the transaction by ID, then two error cases (unbalanced entries → 422, unknown account → 404).

```bash
./scripts/curl-demo.sh              # targets http://localhost:5000
./scripts/curl-demo.sh http://host  # custom base URL
```

**`scripts/seed.ts`** — creates four accounts (Checking, Savings, Revenue, Expenses) and three transactions (customer payment, office supplies, transfer to savings), then prints final balances. Uses fixed IDs — safe to run against a fresh server; duplicate runs against an existing server will log 409s and continue.

```bash
npm run seed                        # targets http://localhost:5000
BASE_URL=http://host npm run seed   # custom base URL
```

NOTE: The demo and seed scripts use different fixed IDs and can be run against the same server instance without conflict.

## Tests

```bash
npm test            # run once
npm run test:watch  # watch mode
```

## Type checking and linting

```bash
npm run typecheck   # tsc --noEmit — catches type errors without emitting output
npm run lint        # ESLint with typescript-eslint strict rules
npm run lint:fix    # auto-fix where possible
npm run check       # typecheck + lint together (useful before committing)
```

TypeScript is configured with `strict: true`. ESLint adds type-aware rules on top — notably `no-floating-promises`, `no-explicit-any`, and `consistent-type-imports`. See [`docs/adr/0006-linting.md`](docs/adr/0006-linting.md) for rule selection rationale.

## API Reference

### Create an account

```bash
POST /accounts

curl --request POST \
  --url http://localhost:5000/accounts \
  --header 'Content-Type: application/json' \
  --data '{
    "name": "Discretionary Funds",
    "direction": "debit"
  }'
```

**Fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `direction` | Yes | `"debit"` or `"credit"` |
| `id` | No | UUID; generated if omitted |
| `name` | No | Human-readable label |
| `balance` | No | Initial balance in USD (default: `0`) |

---

### Get an account

```bash
GET /accounts/:id

curl http://localhost:5000/accounts/71cde2aa-b9bc-496a-a6f1-34964d05e6fd
```

---

### Create a transaction

```bash
POST /transactions

curl --request POST \
  --url http://localhost:5000/transactions \
  --header 'Content-Type: application/json' \
  --data '{
    "name": "Cash withdrawal",
    "entries": [
      { "direction": "debit",  "account_id": "<account-id-1>", "amount": 100 },
      { "direction": "credit", "account_id": "<account-id-2>", "amount": 100 }
    ]
  }'
```

**Fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `entries` | Yes | Array of entry objects (minimum 2) |
| `entries[].direction` | Yes | `"debit"` or `"credit"` |
| `entries[].account_id` | Yes | UUID of an existing account |
| `entries[].amount` | Yes | Positive number in USD |
| `id` | No | UUID; generated if omitted |
| `name` | No | Human-readable label |

---

## Business Rules

### Double-entry balancing

Every transaction must balance: the sum of all debit entry amounts must equal the sum of all credit entry amounts. Unbalanced transactions are rejected with `422 Unprocessable Entity`.

### Balance update rules

When an entry is applied to an account:

| Account direction | Entry direction | Effect |
|-------------------|-----------------|--------|
| debit | debit | balance increases |
| credit | credit | balance increases |
| debit | credit | balance decreases |
| credit | debit | balance decreases |

### ACID (critical guarantees for a ledger system)

#### Atomicity

All validations (account existence, entry balancing) run before any balance is modified. A transaction either applies completely or not at all — there are no partial updates.

#### Consistency

A consistent transaction only moves the system from one valid state to another. For this ledger, two invariants must hold after every transaction:

1. **Balanced entries** — the sum of all debit amounts equals the sum of all credit amounts.
2. **Account existence** — every `account_id` in a transaction references an account that exists.

Both are enforced in application code before any mutation is applied. In a relational database these would typically be enforced by the database itself — check constraints for balancing, foreign key constraints for account existence — making them impossible to violate even through direct storage access. Here they live in the route layer, which means any future code path that writes to storage while bypassing the routes would silently bypass these constraints. This is a deliberate design consideration: the `storage/interface.ts` contract does not re-enforce business rules, so any new storage consumer must go through the same validation layer.

#### Isolation

An isolated transaction does not observe the intermediate state of any concurrent transaction. For this implementation, isolation is provided for free by Node's event loop: all route handler code is synchronous, so each handler runs to completion before any other request is processed. No two requests can interleave, which gives effective serializable isolation at zero cost.

This guarantee does not survive the introduction of async I/O. An `await` in a handler yields the event loop, creating a window where another request can read a stale value, compute a new balance from it, and write — silently overwriting the first request's update. See [`docs/adr/0009-concurrency.md`](docs/adr/0009-concurrency.md) for the options analysis and decision.

#### Durability

A durable transaction survives process failures. This implementation explicitly does not provide durability — all data lives in memory and is lost on process restart.

In production, durability is the responsibility of the storage layer: write-ahead logs (WAL), `fsync` guarantees, synchronous replication, and backup strategies. The `storage/interface.ts` contract is designed so a persistent backend can replace the in-memory Maps without changing route logic.

### Monetary representation

Entry and balance amounts are stored internally as **integer cents** (e.g. $10.50 is stored as `1050`). The API accepts and returns decimal dollars; conversion happens at the schema boundary on input and in the serialization layer on output. Integer arithmetic eliminates the floating-point precision errors that would otherwise affect financial calculations (e.g. `0.1 + 0.2 === 0.30000000000000004` in IEEE 754 — not `0.3`). This means a transaction crediting $0.10 and $0.20 against a debit of $0.30 balances exactly.

**Maximum amount:** Individual entry amounts and initial account balances are capped at **$90 trillion** (`90_000_000_000_000`). JavaScript's `Number.MAX_SAFE_INTEGER` (~$9 quadrillion) is the largest integer exactly representable in IEEE 754. Dividing by 100 gives the maximum safe dollar-to-cents conversion threshold (~$90.07 trillion). The cap is set to $90 trillion — a clean round number safely below that boundary — to prevent silent precision loss for amounts near the edge. Requests exceeding this limit are rejected with a `400` error.

### Negative balances

Account balances can go negative under the current implementation. The spec defines no negative balance policy, and the correct policy depends on account type: asset and expense accounts generally should not go negative (an overdraft), while liability and equity accounts can legitimately carry a negative balance. Rather than impose a policy the spec does not define, this is left as an explicit open question — in production the policy would be defined per account type.

---

## Security

### What is in place

- **Input validation** — Zod schemas enforce type, format, and range on all request bodies. Invalid inputs are rejected with `400` before reaching business logic.
- **Body size limit** — Express's `express.json()` imposes a 100 kb default limit, providing a baseline against oversized payloads.
- **No stack traces in responses** — All error responses return `{ "error": "message" }` only. Internal state, file paths, and stack frames are never included.
- **UUID default** — UUIDs contain only hex digits and hyphens. No SQL special characters can appear in an ID field in default mode, providing implicit injection protection if the storage layer ever migrates to SQL.

### Intentionally absent

| Concern | Status | Production mitigation |
|---------|--------|-----------------------|
| Authentication / authorization | Not implemented — out of spec scope | API keys, JWT, or OAuth 2.0 depending on caller model |
| Rate limiting | Not implemented — requires persistent state | API gateway or reverse proxy (nginx `limit_req`, Cloudflare, etc.) |
| TLS | Not implemented — infrastructure concern | Reverse proxy (nginx, Caddy, cloud LB) terminates TLS |
| CORS | Not configured — correct for backend API | Add an origin allowlist if a browser client is needed |

### Injection

In-memory `Map` storage has no query parser — arbitrary characters in IDs or names cannot cause injection at the storage layer. In **`any` mode**, if a SQL backend is added, parameterized queries (not input sanitization) are the required mitigation. See [`docs/adr/0008-security.md`](docs/adr/0008-security.md) for the full analysis.

---

## Architecture

```
src/
├── index.ts          # Server entry point — binds port, logs effective config
├── app.ts            # Express app — no listen(), importable by tests; hosts error handler
├── config.ts         # Runtime configuration — loads .env, exports typed config object
├── errors.ts         # AppError hierarchy — maps domain failures to HTTP status codes
├── types.ts          # TypeScript interfaces (Account, Transaction, Entry)
├── schemas.ts        # Zod schemas for request validation; id format driven by config
├── serializers.ts    # Converts internal cents representation to dollar amounts on output
├── engine/
│   └── ledger.ts     # Pure business logic (balance rules, entry application)
├── storage/
│   ├── interface.ts  # Store interface — decouples routes from the in-memory implementation
│   └── memory.ts     # In-memory Maps; storage/ is the natural home for future backends
└── routes/
    ├── accounts.ts
    └── transactions.ts
```

`engine/` contains pure functions with no framework or storage dependencies — the core rules are independently testable. `storage/` is structured so that a future persistent backend can sit alongside `memory.ts` during a migration; `interface.ts` defines the `Store` contract that any backend must satisfy. `config.ts` loads runtime configuration from the environment once at startup and exports a typed `config` object consumed by `schemas.ts` and `index.ts`. `serializers.ts` handles the cents-to-dollars conversion at the output boundary, keeping internal representation separate from the API contract. `errors.ts` centralizes the mapping from domain failures to HTTP status codes, keeping route handlers thin and the API response envelope consistent.

See [`docs/adr/`](docs/adr/) for documented architecture decisions.

---

## Production Roadmap

Concerns intentionally deferred from this prototype, in rough priority order:

| Concern | Notes |
|---------|-------|
| Authentication / authorization | API keys or JWT; required before any real deployment |
| Structured logging | Replace `console.log` with `pino` or similar; eliminates log injection, enables log aggregation |
| Rate limiting | Delegate to API gateway or reverse proxy; prevents memory exhaustion |
| Persistent storage | Drop-in behind `storage/interface.ts`; in-memory Maps are test/demo only; Durability would be a discrete requirement before production green light |
| Negative balance policy | Per-account-type rules (asset/expense vs liability/equity); see Business Rules section |
| Concurrency safety | No action needed for current implementation — see [`docs/adr/0009-concurrency.md`](docs/adr/0009-concurrency.md) for options analysis and decision gate |
| TLS | Terminate at reverse proxy (nginx, Caddy, cloud LB) |
| CORS | Add origin allowlist if a browser client is introduced |
