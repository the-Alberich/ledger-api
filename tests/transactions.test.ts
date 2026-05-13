import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { reset } from '../src/storage/memory.js';

const DEBIT_ACCOUNT_ID = 'fa967ec9-5be2-4c26-a874-7eeeabfc6da8';
const CREDIT_ACCOUNT_ID = 'dbf17d00-8701-4c4e-9fc5-6ae33c324309';
const TRANSACTION_ID = '3256dc3c-7b18-4a21-95c6-146747cf2971';

beforeEach(async () => {
  await request(app).post('/accounts').send({ id: DEBIT_ACCOUNT_ID, direction: 'debit' });
  await request(app).post('/accounts').send({ id: CREDIT_ACCOUNT_ID, direction: 'credit' });
});

afterEach(() => reset());

describe('POST /transactions', () => {
  it('creates a balanced transaction and updates account balances', async () => {
    const res = await request(app)
      .post('/transactions')
      .send({
        name: 'test',
        id: TRANSACTION_ID,
        entries: [
          { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 100 },
          { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 100 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: TRANSACTION_ID, name: 'test' });
    expect(res.body.entries).toHaveLength(2);
    expect(res.body.entries[0].amount).toBe(100);

    // Debit account + debit entry → balance increases
    const debitAcct = await request(app).get(`/accounts/${DEBIT_ACCOUNT_ID}`);
    expect(debitAcct.body.balance).toBe(100);

    // Credit account + credit entry → balance increases
    const creditAcct = await request(app).get(`/accounts/${CREDIT_ACCOUNT_ID}`);
    expect(creditAcct.body.balance).toBe(100);
  });

  it('correctly decreases balance when directions differ', async () => {
    await request(app).post('/transactions').send({
      entries: [
        { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 200 },
        { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 200 },
      ],
    });

    await request(app).post('/transactions').send({
      entries: [
        { direction: 'credit', account_id: DEBIT_ACCOUNT_ID, amount: 50 },
        { direction: 'debit', account_id: CREDIT_ACCOUNT_ID, amount: 50 },
      ],
    });

    const debitAcct = await request(app).get(`/accounts/${DEBIT_ACCOUNT_ID}`);
    expect(debitAcct.body.balance).toBe(150); // 200 - 50

    const creditAcct = await request(app).get(`/accounts/${CREDIT_ACCOUNT_ID}`);
    expect(creditAcct.body.balance).toBe(150); // 200 - 50
  });

  it('handles decimal dollar amounts and returns correct decimal balance', async () => {
    const res = await request(app).post('/transactions').send({
      entries: [
        { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 10.50 },
        { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 10.50 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.entries[0].amount).toBe(10.50);

    const debitAcct = await request(app).get(`/accounts/${DEBIT_ACCOUNT_ID}`);
    expect(debitAcct.body.balance).toBe(10.50);
  });

  it('balances $0.10 + $0.20 = $0.30 correctly (would fail with floating-point arithmetic)', async () => {
    // Without integer cents: 0.1 + 0.2 = 0.30000000000000004 in IEEE 754.
    // isBalanced would reject this valid transaction. With cents: 10 + 20 = 30.
    const res = await request(app).post('/transactions').send({
      entries: [
        { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 0.10 },
        { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 0.20 },
        { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 0.30 },
      ],
    });

    expect(res.status).toBe(201);

    const debitAcct = await request(app).get(`/accounts/${DEBIT_ACCOUNT_ID}`);
    expect(debitAcct.body.balance).toBe(0.30);
  });

  it('returns 409 when transaction id already exists', async () => {
    const payload = {
      id: TRANSACTION_ID,
      entries: [
        { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 100 },
        { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 100 },
      ],
    };
    await request(app).post('/transactions').send(payload);
    const res = await request(app).post('/transactions').send(payload);
    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 422 when entries do not balance', async () => {
    const res = await request(app)
      .post('/transactions')
      .send({
        entries: [
          { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 100 },
          { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 50 },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 404 when an account_id does not exist', async () => {
    const res = await request(app)
      .post('/transactions')
      .send({
        entries: [
          { direction: 'debit', account_id: '00000000-0000-0000-0000-000000000000', amount: 100 },
          { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 100 },
        ],
      });

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });

  it('does not update any balances when an account_id is missing (atomicity)', async () => {
    await request(app)
      .post('/transactions')
      .send({
        entries: [
          { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 100 },
          { direction: 'credit', account_id: '00000000-0000-0000-0000-000000000000', amount: 100 },
        ],
      });

    const debitAcct = await request(app).get(`/accounts/${DEBIT_ACCOUNT_ID}`);
    expect(debitAcct.body.balance).toBe(0);
  });

  it('returns 400 when entries field is missing', async () => {
    const res = await request(app).post('/transactions').send({ name: 'bad' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when entry amount is zero or negative', async () => {
    const res = await request(app)
      .post('/transactions')
      .send({
        entries: [
          { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 0 },
          { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 0 },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
});

describe('GET /transactions/:id', () => {
  it('returns an existing transaction with serialized amounts', async () => {
    await request(app)
      .post('/transactions')
      .send({
        id: TRANSACTION_ID,
        entries: [
          { direction: 'debit', account_id: DEBIT_ACCOUNT_ID, amount: 100 },
          { direction: 'credit', account_id: CREDIT_ACCOUNT_ID, amount: 100 },
        ],
      });

    const res = await request(app).get(`/transactions/${TRANSACTION_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(TRANSACTION_ID);
    expect(res.body.entries).toHaveLength(2);
    expect(res.body.entries[0].amount).toBe(100);
  });

  it('returns 404 for unknown transaction', async () => {
    const res = await request(app).get(`/transactions/${TRANSACTION_ID}`);
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 for a malformed (non-UUID) id in the path', async () => {
    const res = await request(app).get('/transactions/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
});
