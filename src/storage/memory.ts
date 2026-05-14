import type { Account, Transaction } from '../types.js';
import type { Store } from './interface.js';

const accounts = new Map<string, Account>();
const transactions = new Map<string, Transaction>();

/**
 * Synchronous reset — keeps the named export for test backward-compatibility.
 * Tests call reset() directly (without await) in afterEach hooks.
 */
export function reset(): void {
  accounts.clear();
  transactions.clear();
}

export const memoryStore: Store = {
  hasAccount(id) {
    return Promise.resolve(accounts.has(id));
  },
  getAccount(id) {
    return Promise.resolve(accounts.get(id));
  },
  createAccount(account) {
    accounts.set(account.id, account);
    return Promise.resolve();
  },
  hasTransaction(id) {
    return Promise.resolve(transactions.has(id));
  },
  getTransaction(id) {
    return Promise.resolve(transactions.get(id));
  },
  /**
   * In-memory commitTransaction is trivially atomic: Node's synchronous
   * event loop guarantees no other handler runs while this executes.
   */
  commitTransaction(transaction, updates) {
    for (const update of updates) {
      const account = accounts.get(update.accountId);
      if (account) {
        account.balance = update.newBalance;
      }
    }
    transactions.set(transaction.id, transaction);
    return Promise.resolve();
  },
  reset() {
    accounts.clear();
    transactions.clear();
    return Promise.resolve();
  },
};
