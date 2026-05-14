import { config } from '../config.js';
import { memoryStore } from './memory.js';
import { initPostgres, postgresStore } from './postgres.js';
import type { Store } from './interface.js';

let store: Store = memoryStore;

/**
 * Called once at server startup (src/index.ts).
 * If DATABASE_URL is set, initialises the PostgreSQL pool and runs DDL;
 * otherwise the in-memory store is used with no I/O.
 */
export async function initStore(): Promise<void> {
  if (config.databaseUrl) {
    await initPostgres(config.databaseUrl);
    store = postgresStore;
  }
}

export function getStore(): Store {
  return store;
}
