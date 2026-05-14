/**
 * scripts/seed.ts
 *
 * Populates the running API with a canonical set of accounts and transactions
 * for manual exploration and demos. Safe to run multiple times against a fresh
 * server instance (fixed IDs — duplicate runs will get 409s on accounts that
 * already exist, which are logged and ignored).
 *
 * Usage:
 *   npx tsx scripts/seed.ts              # targets http://localhost:5000
 *   BASE_URL=http://host npx tsx scripts/seed.ts
 */

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5000';

interface ApiResponse {
  status: number;
  body: unknown;
}

async function post(path: string, body: unknown): Promise<ApiResponse> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function get(path: string): Promise<ApiResponse> {
  const res = await fetch(`${BASE_URL}${path}`);
  return { status: res.status, body: await res.json() };
}

function log(label: string, res: ApiResponse): void {
  const tag = res.status >= 400 ? '✗' : '✓';
  // eslint-disable-next-line no-console
  console.log(`${tag} [${res.status}] ${label}`);
  // eslint-disable-next-line no-console
  console.log(`  ${JSON.stringify(res.body)}\n`);
}

async function seed(): Promise<void> {
  // eslint-disable-next-line no-console
  console.log(`Seeding ${BASE_URL}\n`);

  // ── Accounts ────────────────────────────────────────────────────────────────

  const checking = await post('/accounts', {
    id: 'aaaaaaaa-0001-0000-0000-000000000001',
    name: 'Checking',
    direction: 'debit',
  });
  log('POST /accounts — Checking (debit)', checking);

  const savings = await post('/accounts', {
    id: 'aaaaaaaa-0001-0000-0000-000000000002',
    name: 'Savings',
    direction: 'debit',
    balance: 1000,
  });
  log('POST /accounts — Savings (debit, initial balance $1000)', savings);

  const revenue = await post('/accounts', {
    id: 'aaaaaaaa-0001-0000-0000-000000000003',
    name: 'Revenue',
    direction: 'credit',
  });
  log('POST /accounts — Revenue (credit)', revenue);

  const expenses = await post('/accounts', {
    id: 'aaaaaaaa-0001-0000-0000-000000000004',
    name: 'Expenses',
    direction: 'debit',
  });
  log('POST /accounts — Expenses (debit)', expenses);

  // ── Transactions ─────────────────────────────────────────────────────────────

  const t1 = await post('/transactions', {
    id: 'bbbbbbbb-0001-0000-0000-000000000001',
    name: 'Customer payment received',
    entries: [
      { direction: 'debit',  account_id: 'aaaaaaaa-0001-0000-0000-000000000001', amount: 500 },
      { direction: 'credit', account_id: 'aaaaaaaa-0001-0000-0000-000000000003', amount: 500 },
    ],
  });
  log('POST /transactions — Customer payment $500 (Checking +500, Revenue +500)', t1);

  const t2 = await post('/transactions', {
    id: 'bbbbbbbb-0001-0000-0000-000000000002',
    name: 'Office supplies',
    entries: [
      { direction: 'debit',  account_id: 'aaaaaaaa-0001-0000-0000-000000000004', amount: 49.99 },
      { direction: 'credit', account_id: 'aaaaaaaa-0001-0000-0000-000000000001', amount: 49.99 },
    ],
  });
  log('POST /transactions — Office supplies $49.99 (Expenses +49.99, Checking -49.99)', t2);

  const t3 = await post('/transactions', {
    id: 'bbbbbbbb-0001-0000-0000-000000000003',
    name: 'Transfer to savings',
    entries: [
      { direction: 'credit', account_id: 'aaaaaaaa-0001-0000-0000-000000000001', amount: 200 },
      { direction: 'debit',  account_id: 'aaaaaaaa-0001-0000-0000-000000000002', amount: 200 },
    ],
  });
  log('POST /transactions — Transfer $200 to savings (Checking -200, Savings +200)', t3);

  // ── Final balances ───────────────────────────────────────────────────────────

  // eslint-disable-next-line no-console
  console.log('── Final balances ──────────────────────────────────');

  for (const [name, id] of [
    ['Checking',  'aaaaaaaa-0001-0000-0000-000000000001'],
    ['Savings',   'aaaaaaaa-0001-0000-0000-000000000002'],
    ['Revenue',   'aaaaaaaa-0001-0000-0000-000000000003'],
    ['Expenses',  'aaaaaaaa-0001-0000-0000-000000000004'],
  ] as const) {
    const res = await get(`/accounts/${id}`);
    const balance = (res.body as { balance: number }).balance;
    // eslint-disable-next-line no-console
    console.log(`  ${name.padEnd(12)} $${balance}`);
  }

  // eslint-disable-next-line no-console
  console.log('\nSeed complete.');
}

seed().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('Seed failed:', err);
  process.exit(1);
});
