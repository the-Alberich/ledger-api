import type { Cents, Direction } from '../types.js';

/**
 * Computes the new balance after applying a ledger entry to an account.
 * Amounts are in integer cents — arithmetic is exact.
 *
 * Rules:
 *   - Same direction  → balance increases (debit account + debit entry, credit account + credit entry)
 *   - Opposite direction → balance decreases
 */
export function applyEntry(
  accountDirection: Direction,
  entryDirection: Direction,
  balance: Cents,
  amount: Cents,
): Cents {
  return accountDirection === entryDirection ? balance + amount : balance - amount;
}

/**
 * Returns true if the entries balance: sum of debits === sum of credits.
 * Integer cent arithmetic guarantees exact equality with no floating-point error.
 */
export function isBalanced(entries: Array<{ direction: Direction; amount: Cents }>): boolean {
  let debits = 0;
  let credits = 0;
  for (const entry of entries) {
    if (entry.direction === 'debit') {
      debits += entry.amount;
    } else {
      credits += entry.amount;
    }
  }
  return debits === credits;
}
