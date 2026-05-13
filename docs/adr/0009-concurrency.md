# ADR 0009 — Concurrency Safety

**Status:** Deferred

---

## Context

Node.js executes JavaScript on a single thread. The event loop processes callbacks one at a time, and each callback runs to completion before the next one starts. This means that for any handler containing only synchronous operations, the entire read-modify-write sequence is atomic from the system's perspective — no other request can observe intermediate state or interleave a competing write.

All route handlers in this implementation are synchronous. There are no `await` calls in any handler, so every request runs to completion without yielding the event loop. This gives effective serializable isolation for free: two concurrent `POST /transactions` requests against the same accounts cannot interleave, because the second handler cannot start until the first has finished.

The question of concurrency safety only becomes relevant when **async I/O is introduced** — specifically, when the in-memory Maps are replaced by a storage backend that requires awaiting a network or disk response. An `await` is a voluntary yield: Node suspends the current callback, returns control to the event loop, and other callbacks (including other request handlers) may run before the awaited operation resolves.

### The race condition

With async storage, a classic time-of-check/time-of-use (TOCTOU) race becomes possible:

```
Request A:  balance = await storage.get('account-1')   // reads 100 → YIELDS
Request B:  balance = await storage.get('account-1')   // reads 100 → YIELDS
Request A resumes: await storage.set('account-1', 150) // writes 100 + 50 = 150 ✓
Request B resumes: await storage.set('account-1', 150) // writes 100 + 50 = 150 ✗
                                                        // should be 200
```

Both requests read the same stale value. The second write silently overwrites the first. For a financial ledger, this is a correctness failure: a transaction's balance update is lost without error.

---

## Options

### 1. Database transactions (ACID)

For a relational database backend, the correct tool is a database transaction wrapping the entire read-modify-write sequence. The database's isolation level guarantees that concurrent transactions do not observe each other's intermediate state.

**Tradeoffs:**
- Correct and standard for relational storage
- Isolation level matters: Read Committed (common default) permits lost updates; Repeatable Read or Serializable is required for ledger correctness
- Requires transaction support from the ORM or query library
- Not applicable to non-relational backends

### 2. Optimistic concurrency control

Read a version number alongside the row. On write, assert the version has not changed since the read. If it has (another writer intervened), abort and retry the entire operation.

**Tradeoffs:**
- Low overhead in low-contention scenarios — no locks held during the read phase
- Requires retry logic in the application
- Degrades under high contention (many retries, wasted work)
- Requires version columns in the schema

### 3. Pessimistic locking (`SELECT FOR UPDATE`)

Acquire an exclusive row lock at read time. No other writer can read or modify the row until the lock is released at transaction commit. Standard in relational databases.

**Tradeoffs:**
- Correct under high contention
- Holds locks for the duration of the transaction — can cause deadlocks if locks are acquired in inconsistent order across transactions
- Reduces throughput when contention is high
- Requires transaction and locking support from the database

### 4. Application-level mutex (`async-mutex`)

Wrap the read-modify-write sequence in an in-process mutex. Only one coroutine holds the lock at a time; others queue. Applicable when the storage backend is async but still in-process (e.g. SQLite via `better-sqlite3` in async mode, or an async in-memory store).

**Tradeoffs:**
- Correct for single-process deployments
- Does not scale across multiple processes or instances — each process has its own mutex
- Adds latency: all writes are serialized through a single lock regardless of which accounts are involved
- Unnecessary overhead when the database provides adequate isolation
- Appropriate as a targeted fix if async in-memory storage is introduced before a database migration

### 5. Event sourcing / append-only log

Never update account balances directly. Instead, append immutable events (entries) to a log. Balance is computed by replaying the log, or maintained as a materialized view updated by a single event processor. Concurrent writers append to the log without contention; there is nothing to update in place.

**Tradeoffs:**
- Eliminates write contention entirely
- Natural audit trail — every balance change is a first-class record
- Significantly higher architectural complexity: event schema design, replay logic, snapshot management, eventual consistency of materialized views
- Well-suited to ledger systems at scale; over-engineered for this scope

---

## Decision

**Deferred.** The current implementation has no concurrency risk — synchronous handlers and Node's event loop provide serializable isolation at zero cost. No action is required now.

The correct concurrency strategy depends entirely on which storage backend is chosen, and that decision has not been made. The decision gate is storage selection:

- **Relational database** → database transactions with Repeatable Read or Serializable isolation (or `SELECT FOR UPDATE` for targeted row locking)
- **Non-relational / async in-process store** → application-level mutex as a minimum; evaluate optimistic locking if contention is low
- **High-throughput ledger at scale** → evaluate event sourcing

Application-level mutex (`async-mutex`) is explicitly **not** the recommended default when a real database is added. It serializes all writes through a single application lock, does not scale across processes, and provides weaker guarantees than database-level isolation. It is a reasonable interim measure if async in-memory storage is introduced before the database migration.
