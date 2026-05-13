# Implementation Plan: Conduit Double-Entry Ledger API

## Overview

Build a TypeScript/Node.js REST API implementing a double-entry accounting ledger, per the Conduit BE challenge spec. In-memory storage only. Full test coverage. ADRs documenting key decisions.

**Enhancements beyond spec:** integer cents representation (eliminates IEEE 754 float errors), $90 trillion amount cap (principled `Number.MAX_SAFE_INTEGER` bound), configurable ID validation (UUID strict / any-string permissive), `GET /transactions/:id`, strict ESLint (type-checked rules), structured security analysis.

---

## Stack Decisions

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Framework | Express | Familiarity; industry standard; evaluator legibility; massive ecosystem |
| Testing | Vitest | Jest-compatible API; zero TS/ESM config; faster cold start |
| Validation | Zod | Parse-don't-validate; type inference from schemas; consistent error output |
| Storage | In-memory Maps | Per spec requirement; no database setup |
| Config | dotenv | Standard `.env` loading; no runtime dependencies beyond a single package |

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
│       ├── 0005-error-codes.md
│       ├── 0006-linting.md
│       ├── 0007-configuration.md
│       ├── 0008-security.md
│       └── 0009-concurrency.md
├── src/
│   ├── index.ts            # Server entry — binds port, logs effective config
│   ├── app.ts              # Express app — no listen(), importable for tests; hosts error handler
│   ├── config.ts           # Runtime config — loads .env, exports typed config + configSummary
│   ├── errors.ts           # AppError hierarchy — maps domain failures to HTTP status codes
│   ├── types.ts            # Interfaces: Account, Transaction, Entry, Direction, Cents
│   ├── schemas.ts          # Zod schemas; id format (UUID vs any) driven by config
│   ├── serializers.ts      # Cents → dollars conversion at the output boundary
│   ├── engine/
│   │   └── ledger.ts       # Pure business logic: applyEntry(), isBalanced()
│   ├── storage/
│   │   ├── interface.ts    # Store interface — decouples routes from implementation
│   │   └── memory.ts       # In-memory Maps + reset() helper for test isolation
│   └── routes/
│       ├── accounts.ts     # POST /accounts, GET /accounts/:id
│       └── transactions.ts # POST /transactions, GET /transactions/:id
├── tests/
│   ├── ledger.test.ts      # Unit tests for pure ledger logic
│   ├── accounts.test.ts    # Supertest integration tests for account endpoints
│   ├── transactions.test.ts # Supertest integration tests for transaction endpoints
│   ├── app.test.ts         # Health endpoint and malformed JSON handling
│   └── overflow.test.ts    # Amount cap boundary tests
├── .env.example            # Documents supported env vars with comments
├── .gitignore
├── .nvmrc
├── eslint.config.mjs
├── package.json
├── tsconfig.json
├── tsconfig.test.json      # Extends base; includes tests/ for type-checked ESLint rules
└── README.md
```

---

## Key Architectural Principles

### 1. app.ts / index.ts separation
`app.ts` creates and exports the Express app without calling `listen()`. `index.ts` imports it and starts the server. This allows supertest to import the app directly in tests without port conflicts or server lifecycle management.

### 2. Pure business logic in engine/ledger.ts
All balance calculation logic lives in framework-agnostic pure functions. No Express imports, no storage access. Independently testable.

```typescript
applyEntry(accountDirection, entryDirection, balance: Cents, amount: Cents): Cents
// Same direction → balance + amount
// Different direction → balance - amount

isBalanced(entries): boolean
// sum(debits) === sum(credits) — exact integer equality, no float error
```

### 3. Layered subdirectories
`engine/` groups domain logic. `storage/` houses the in-memory implementation behind an interface, ready for a future persistent backend. `config.ts` is the single source of truth for runtime configuration. `serializers.ts` handles the cents/dollars boundary. `errors.ts` centralizes the mapping from domain failures to HTTP status codes.

### 4. In-memory store with test reset
`storage/memory.ts` exports Maps and a `reset()` function. Tests call `reset()` in `afterEach` for full isolation between test cases.

### 5. Integer cents
Amounts are stored as integer cents internally. Schema `transform` converts dollar input to cents on ingest; serializers convert back on output. Eliminates IEEE 754 float errors in balance arithmetic (e.g. `0.1 + 0.2 + 0.3 = 60` cents exactly).

### 6. Configurable ID validation
`ID_VALIDATION=uuid` (default): all client-supplied IDs must be valid UUIDs. `ID_VALIDATION=any`: any non-empty string up to 255 chars. Applies uniformly to body fields and path parameters.

---

## Data Model

```typescript
type Direction = 'debit' | 'credit';
type Cents = number; // always a non-negative integer; never a float

interface Account {
  id: string;
  name?: string;
  balance: Cents;
  direction: Direction;
}

interface Entry {
  id: string;
  direction: Direction;
  amount: Cents;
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
4. Persist to store, return serialized account (201)

### GET /accounts/:id
1. Validate path param against `paramIdSchema` → 400 if malformed
2. Look up by id → 404 if missing
3. Return serialized account (200)

### POST /transactions
1. Parse body with `CreateTransactionSchema` (Zod) → 400 on failure
2. Check for duplicate transaction `id` → 409
3. Verify all `account_id`s exist → 404 per missing account
4. Verify `isBalanced(entries)` → 422 if not balanced
5. Generate UUIDs for transaction and entries as needed
6. Apply each entry to its account via `applyEntry()` (all validations passed before any mutation)
7. Persist transaction, return serialized transaction (201)

### GET /transactions/:id
1. Validate path param against `paramIdSchema` → 400 if malformed
2. Look up by id → 404 if missing
3. Return serialized transaction (200)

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
| Invalid request body or path param | 400 |
| Resource not found | 404 |
| Duplicate id | 409 |
| Business rule violation (unbalanced entries) | 422 |

---

## Test Coverage

### ledger.test.ts (unit)
- All 4 direction combinations from the spec table (in cents)
- Multi-entry balanced and unbalanced cases
- Non-zero starting balances
- Float precision: `0.10 + 0.20 = 0.30` in cents arithmetic

### accounts.test.ts (integration)
- Create with generated id
- Create with provided id and name
- Create with initial balance
- 400 on missing direction
- 400 on invalid direction
- 409 on duplicate id
- GET: returns existing account
- GET: 404 on unknown id
- GET: 400 on malformed (non-UUID) path param

### transactions.test.ts (integration)
- Happy path: balanced transaction, balances updated correctly
- Opposite-direction entries decrease balance
- Decimal dollar amounts round-trip correctly
- Float-would-fail case: `$0.10 + $0.20 = $0.30` balances exactly
- 409 on duplicate transaction id
- 422 on unbalanced entries
- 404 on unknown `account_id`
- Atomicity: no balance changes when an `account_id` is missing
- 400 on missing `entries` field
- 400 on zero/negative entry amount
- GET: returns existing transaction with serialized amounts
- GET: 404 on unknown transaction
- GET: 400 on malformed (non-UUID) path param

### app.test.ts (integration)
- GET /health → 200 `{ status: 'ok' }`
- Malformed JSON body → 400

### overflow.test.ts (integration)
- POST /accounts: accepts initial balance at the $90T cap
- POST /accounts: rejects initial balance above the cap with 400
- POST /transactions: accepts entry amounts at the cap
- POST /transactions: rejects entry amounts above the cap with 400

---

## npm Scripts

```json
{
  "dev":         "tsx watch src/index.ts",
  "build":       "tsc",
  "start":       "node dist/index.js",
  "test":        "vitest run",
  "test:watch":  "vitest",
  "typecheck":   "tsc --noEmit",
  "lint":        "eslint src tests",
  "lint:fix":    "eslint src tests --fix",
  "check":       "npm run typecheck && npm run lint"
}
```

---

## Verification Steps

1. `nvm use && npm install` — correct Node version, clean install
2. `npm run dev` — server starts on port 5000; config summary logged
3. Run example curls from spec verbatim — responses match
4. `npm test` — all 38 tests pass across 5 test files
5. `npm run build` — no TypeScript errors
6. `npm run check` — typecheck + lint clean (one pre-existing non-null assertion warning in transactions.ts, intentional and commented)
