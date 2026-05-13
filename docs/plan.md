# Implementation Plan: Conduit Double-Entry Ledger API

## Overview

Build a TypeScript/Node.js REST API implementing a double-entry accounting ledger, per the Conduit BE challenge spec. In-memory storage only. Three endpoints. Full test coverage. ADRs documenting key decisions.

---

## Stack Decisions

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Framework | Express | Familiarity; industry standard; evaluator legibility; massive ecosystem |
| Testing | Vitest | Jest-compatible API; zero TS/ESM config; faster cold start |
| Validation | Zod | Parse-don't-validate; type inference from schemas; consistent error output |
| Storage | In-memory Maps | Per spec requirement; no database setup |

Full rationale captured in `docs/adr/`.

---

## Project Structure

```
conduit/
├── docs/
│   ├── plan.md             ← this file
│   └── adr/
│       ├── 0001-framework.md
│       ├── 0002-testing.md
│       ├── 0003-validation.md
│       ├── 0004-project-structure.md
│       └── 0005-error-codes.md
├── src/
│   ├── index.ts            # Server entry — binds port, calls listen()
│   ├── app.ts              # Express app — no listen(), importable for tests; hosts error handler middleware
│   ├── errors.ts           # AppError hierarchy — maps domain failures to HTTP status codes
│   ├── types.ts            # Interfaces: Account, Transaction, Entry, Direction
│   ├── schemas.ts          # Zod schemas for POST /accounts and POST /transactions
│   ├── engine/
│   │   └── ledger.ts       # Pure business logic: applyEntry(), isBalanced()
│   ├── storage/
│   │   └── memory.ts       # In-memory Maps + reset() helper for test isolation
│   └── routes/
│       ├── accounts.ts     # POST /accounts, GET /accounts/:id
│       └── transactions.ts # POST /transactions
├── tests/
│   ├── ledger.test.ts      # Unit tests for pure ledger logic
│   ├── accounts.test.ts    # Supertest integration tests for account endpoints
│   └── transactions.test.ts # Supertest integration tests for transaction endpoints
├── .gitignore
├── .nvmrc
├── package.json
├── tsconfig.json
└── README.md
```

---

## Key Architectural Principles

### 1. app.ts / index.ts separation
`app.ts` creates and exports the Express app without calling `listen()`. `index.ts` imports it and starts the server. This allows supertest to import the app directly in tests without port conflicts or server lifecycle management.

### 2. Pure business logic in engine/ledger.ts
All balance calculation logic lives in framework-agnostic pure functions. No Express imports, no storage access. Independently testable.

```typescript
applyEntry(accountDirection, entryDirection, balance, amount): Cents
// Same direction → balance + amount
// Different direction → balance - amount

isBalanced(entries): boolean
// sum(debits) === sum(credits) — exact integer equality, no float error
```

### 3. Layered subdirectories
`engine/` groups domain logic. `storage/` houses the in-memory implementation alongside any future persistent backend during migration. `errors.ts` centralizes the mapping from domain failures to HTTP status codes, keeping route handlers thin.

### 4. In-memory store with test reset
`storage/memory.ts` exports two Maps and a `reset()` function. Tests call `reset()` in `afterEach` to ensure full isolation between test cases.

---

## Data Model

```typescript
type Direction = 'debit' | 'credit';

interface Account {
  id: string;
  name?: string;
  balance: Cents;  // stored as integer cents internally
  direction: Direction;
}

interface Entry {
  id: string;
  direction: Direction;
  amount: Cents;  // stored as integer cents internally
  account_id: string;
}

interface Transaction {
  id: string;
  name?: string;
  entries: Entry[];
}
```

---

## API Behaviour

### POST /accounts
1. Parse body with `CreateAccountSchema` (Zod) → 400 on failure
2. Generate UUID if `id` not provided
3. Check for duplicate `id` → 409
4. Persist to store, return account (201)

### GET /accounts/:id
1. Look up by id → 404 if missing
2. Return account (200)

### POST /transactions
1. Parse body with `CreateTransactionSchema` (Zod) → 400 on failure
2. Verify all `account_id`s exist → 404 per missing account
3. Verify `isBalanced(entries)` → 422 if not balanced
4. Generate UUIDs for transaction and entries as needed
5. Apply each entry to its account via `applyEntry()` (all validations passed before any mutation)
6. Persist transaction, return it (201)

---

## Error Response Shape

All error responses use a consistent shape:
```json
{ "error": "human-readable message" }
```

---

## HTTP Status Codes

| Situation | Code |
|-----------|------|
| Success (read) | 200 |
| Success (created) | 201 |
| Invalid request body (Zod failure) | 400 |
| Resource not found | 404 |
| Duplicate account id | 409 |
| Business rule violation (unbalanced entries) | 422 |

---

## Test Coverage

### ledger.test.ts (unit)
- All 4 direction combinations from the spec table
- Multi-entry balanced and unbalanced cases
- Non-zero starting balances

### accounts.test.ts (integration)
- Create with generated id
- Create with provided id and name
- Create with initial balance
- 400 on missing direction
- 400 on invalid direction
- 409 on duplicate id
- GET: returns existing account
- GET: 404 on unknown id

### transactions.test.ts (integration)
- Happy path: balances updated correctly (same-direction increase)
- Opposite-direction entries decrease balance
- 422 on unbalanced entries
- 404 on unknown account_id
- Atomicity: no balance changes when account_id is missing
- 400 on missing entries field
- 400 on zero/negative entry amount

---

## npm Scripts

```json
{
  "dev":        "tsx watch src/index.ts",
  "build":      "tsc",
  "start":      "node dist/index.js",
  "test":       "vitest run",
  "test:watch": "vitest"
}
```

---

## Verification Steps

1. `nvm use && npm install` — correct Node version, clean install
2. `npm run dev` — server starts on port 5000
3. Run example curls from spec verbatim — responses match
4. `npm test` — all tests pass
5. `npm run build` — no TypeScript errors
