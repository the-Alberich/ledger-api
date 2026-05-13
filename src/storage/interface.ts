import type { Account, Transaction } from '../types.js';

/**
 * Contract that any storage backend must satisfy.
 * Currently implemented by storage/memory.ts.
 * A future persistent backend (e.g. storage/postgres.ts) would implement
 * the same interface, allowing routes to remain unchanged.
 */
export interface Store {
  accounts: Map<string, Account>;
  transactions: Map<string, Transaction>;
  reset(): void;
}
