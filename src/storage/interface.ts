import type { Account, Cents, Transaction } from '../types.js';

export interface BalanceUpdate {
  accountId: string;
  newBalance: Cents;
}

/**
 * Contract that any storage backend must satisfy.
 *
 * All methods are async so that both in-memory and I/O-bound backends
 * (PostgreSQL, SQLite, etc.) can implement the same interface without the
 * routes caring which backend is active.
 *
 * Currently implemented by:
 *   storage/memory.ts   — in-memory Maps (default, test/demo)
 *   storage/postgres.ts — PostgreSQL via node-postgres (production)
 */
export interface Store {
  // Accounts
  hasAccount(id: string): Promise<boolean>;
  getAccount(id: string): Promise<Account | undefined>;
  createAccount(account: Account): Promise<void>;

  // Transactions
  hasTransaction(id: string): Promise<boolean>;
  getTransaction(id: string): Promise<Transaction | undefined>;

  /**
   * Atomically persist a transaction and apply all balance updates.
   *
   * In-memory: synchronous operations wrapped in a resolved promise —
   * trivially atomic because Node's event loop serialises synchronous code.
   *
   * PostgreSQL: wrapped in a BEGIN/COMMIT block with REPEATABLE READ
   * isolation, preventing lost updates from concurrent requests.
   */
  commitTransaction(transaction: Transaction, updates: BalanceUpdate[]): Promise<void>;

  /** Wipe all data. Used by tests to isolate cases via afterEach. */
  reset(): Promise<void>;
}
