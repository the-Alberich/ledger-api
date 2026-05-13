import type { Account, Cents, Entry, Transaction } from './types.js';

/**
 * Convert internal cents representation to decimal dollars for API responses.
 * Division by 100 is exact for all valid cent values (multiples of 1).
 */
const centsToDollars = (cents: Cents): number => cents / 100;

export function serializeAccount(account: Account) {
  return {
    id: account.id,
    direction: account.direction,
    balance: centsToDollars(account.balance),
    ...(account.name !== undefined && { name: account.name }),
  };
}

export function serializeTransaction(transaction: Transaction) {
  return {
    id: transaction.id,
    entries: transaction.entries.map(serializeEntry),
    ...(transaction.name !== undefined && { name: transaction.name }),
  };
}

function serializeEntry(entry: Entry) {
  return {
    id: entry.id,
    direction: entry.direction,
    amount: centsToDollars(entry.amount),
    account_id: entry.account_id,
  };
}
