# Conduit Ledger API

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

### Atomicity

All validations (account existence, entry balancing) run before any balance is modified. A transaction either applies completely or not at all — there are no partial updates.

### Monetary representation

Entry and balance amounts are stored internally as **integer cents** (e.g. $10.50 is stored as `1050`). The API accepts and returns decimal dollars; conversion happens at the schema boundary on input and in the serialization layer on output. Integer arithmetic eliminates the floating-point precision errors that would otherwise affect financial calculations (e.g. `0.1 + 0.2 === 0.30000000000000004` in IEEE 754 — not `0.3`). This means a transaction crediting $0.10 and $0.20 against a debit of $0.30 balances exactly.

**Maximum amount:** Individual entry amounts and initial account balances are capped at **$90 trillion** (`90_000_000_000_000`). JavaScript's `Number.MAX_SAFE_INTEGER` (~$9 quadrillion) is the largest integer exactly representable in IEEE 754. Dividing by 100 gives the maximum safe dollar-to-cents conversion threshold (~$90.07 trillion). The cap is set to $90 trillion — a clean round number safely below that boundary — to prevent silent precision loss for amounts near the edge. Requests exceeding this limit are rejected with a `400` error.

### Negative balances

Account balances can go negative under the current implementation. The spec defines no negative balance policy, and the correct policy depends on account type: asset and expense accounts generally should not go negative (an overdraft), while liability and equity accounts can legitimately carry a negative balance. Rather than impose a policy the spec does not define, this is left as an explicit open question — in production the policy would be defined per account type.

---

## Architecture

```
src/
├── index.ts          # Server entry point — binds port
├── app.ts            # Express app — no listen(), importable by tests; hosts error handler
├── errors.ts         # AppError hierarchy — maps domain failures to HTTP status codes
├── types.ts          # TypeScript interfaces (Account, Transaction, Entry)
├── schemas.ts        # Zod schemas for request validation
├── engine/
│   └── ledger.ts     # Pure business logic (balance rules, entry application)
├── storage/
│   └── memory.ts     # In-memory Maps; storage/ is the natural home for future backends
└── routes/
    ├── accounts.ts
    └── transactions.ts
```

`engine/` contains pure functions with no framework or storage dependencies — the core rules are independently testable. `storage/` is structured so that a future persistent backend can sit alongside `memory.ts` during a migration. `errors.ts` centralizes the mapping from domain failures to HTTP status codes, keeping route handlers thin and the API response envelope consistent.

See [`docs/adr/`](docs/adr/) for documented architecture decisions.
