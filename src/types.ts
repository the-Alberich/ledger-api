export type Direction = 'debit' | 'credit';

/**
 * Monetary amounts are stored internally as integer cents to avoid
 * floating-point precision errors in financial arithmetic.
 * e.g. $10.50 is stored as 1050.
 */
export type Cents = number;

export interface Account {
  id: string;
  name?: string;
  balance: Cents;
  direction: Direction;
}

export interface Entry {
  id: string;
  direction: Direction;
  amount: Cents;
  account_id: string;
}

export interface Transaction {
  id: string;
  name?: string;
  entries: Entry[];
}
