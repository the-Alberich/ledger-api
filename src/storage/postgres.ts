import { Pool } from 'pg';
import type { PoolClient } from 'pg';
import type { Account, Direction, Transaction } from '../types.js';
import type { BalanceUpdate, Store } from './interface.js';

let pool: Pool;

/**
 * DDL run once at startup. CREATE TABLE IF NOT EXISTS is idempotent —
 * safe to re-run against an existing database.
 */
const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS accounts (
    id        TEXT   PRIMARY KEY,
    direction TEXT   NOT NULL,
    balance   BIGINT NOT NULL DEFAULT 0,
    name      TEXT
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id   TEXT PRIMARY KEY,
    name TEXT
  );

  CREATE TABLE IF NOT EXISTS entries (
    id             TEXT   PRIMARY KEY,
    transaction_id TEXT   NOT NULL REFERENCES transactions(id),
    account_id     TEXT   NOT NULL REFERENCES accounts(id),
    direction      TEXT   NOT NULL,
    amount         BIGINT NOT NULL
  );
`;

export async function initPostgres(databaseUrl: string): Promise<void> {
  pool = new Pool({ connectionString: databaseUrl });
  await pool.query(SCHEMA_SQL);
}

// pg returns BIGINT columns as strings to avoid JS integer overflow.
// Our amounts are capped at $90 trillion = 9e15 cents, safely below
// Number.MAX_SAFE_INTEGER (~9.007e15), so parseInt is lossless here.

interface AccountRow {
  id: string;
  direction: string;
  balance: string;
  name: string | null;
}

interface TransactionRow {
  id: string;
  name: string | null;
}

interface EntryRow {
  id: string;
  account_id: string;
  direction: string;
  amount: string;
}

interface ExistsRow {
  exists: boolean;
}

export const postgresStore: Store = {
  async hasAccount(id) {
    const result = await pool.query<ExistsRow>(
      'SELECT EXISTS(SELECT 1 FROM accounts WHERE id = $1) AS exists',
      [id],
    );
    return result.rows[0].exists;
  },

  async getAccount(id) {
    const result = await pool.query<AccountRow>(
      'SELECT id, direction, balance, name FROM accounts WHERE id = $1',
      [id],
    );
    if (result.rows.length === 0) return undefined;
    const row = result.rows[0];
    return {
      id: row.id,
      direction: row.direction as Direction,
      balance: parseInt(row.balance, 10),
      ...(row.name !== null && { name: row.name }),
    };
  },

  async createAccount(account: Account) {
    await pool.query(
      'INSERT INTO accounts (id, direction, balance, name) VALUES ($1, $2, $3, $4)',
      [account.id, account.direction, account.balance, account.name ?? null],
    );
  },

  async hasTransaction(id) {
    const result = await pool.query<ExistsRow>(
      'SELECT EXISTS(SELECT 1 FROM transactions WHERE id = $1) AS exists',
      [id],
    );
    return result.rows[0].exists;
  },

  async getTransaction(id) {
    const txResult = await pool.query<TransactionRow>(
      'SELECT id, name FROM transactions WHERE id = $1',
      [id],
    );
    if (txResult.rows.length === 0) return undefined;
    const txRow = txResult.rows[0];

    const entryResult = await pool.query<EntryRow>(
      'SELECT id, account_id, direction, amount FROM entries WHERE transaction_id = $1 ORDER BY id',
      [id],
    );

    return {
      id: txRow.id,
      ...(txRow.name !== null && { name: txRow.name }),
      entries: entryResult.rows.map((e) => ({
        id: e.id,
        account_id: e.account_id,
        direction: e.direction as Direction,
        amount: parseInt(e.amount, 10),
      })),
    };
  },

  /**
   * Atomically persist a transaction and all balance updates.
   *
   * REPEATABLE READ prevents a concurrent transaction from reading a stale
   * balance between our SELECT (in getAccount) and this UPDATE. If another
   * transaction commits a conflicting balance update first, PostgreSQL
   * serialises the conflict and one of the transactions retries.
   */
  async commitTransaction(transaction: Transaction, updates: BalanceUpdate[]) {
    let client: PoolClient | undefined;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');

      await client.query('INSERT INTO transactions (id, name) VALUES ($1, $2)', [
        transaction.id,
        transaction.name ?? null,
      ]);

      for (const entry of transaction.entries) {
        await client.query(
          'INSERT INTO entries (id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, $4, $5)',
          [entry.id, transaction.id, entry.account_id, entry.direction, entry.amount],
        );
      }

      for (const update of updates) {
        await client.query('UPDATE accounts SET balance = $1 WHERE id = $2', [
          update.newBalance,
          update.accountId,
        ]);
      }

      await client.query('COMMIT');
    } catch (err) {
      if (client) {
        await client.query('ROLLBACK').catch(() => {
          // Ignore rollback errors — the original error is the one to propagate.
        });
      }
      throw err;
    } finally {
      if (client) client.release();
    }
  },

  /** Wipe all data. Used by tests; not exposed via any route. */
  async reset() {
    await pool.query('TRUNCATE entries, transactions, accounts');
  },
};
