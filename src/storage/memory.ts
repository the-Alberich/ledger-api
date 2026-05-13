import type { Account, Transaction } from '../types.js';
import type { Store } from './interface.js';

export const accounts = new Map<string, Account>();
export const transactions = new Map<string, Transaction>();

export function reset(): void {
  accounts.clear();
  transactions.clear();
}

/**
 * Full store object satisfying the Store interface.
 * Routes can import individual Maps for convenience, or import `store`
 * for dependency injection and easier future swapping of backends.
 */
export const store: Store = { accounts, transactions, reset };
