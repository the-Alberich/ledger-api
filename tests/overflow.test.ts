import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { MAX_AMOUNT_DOLLARS } from '../src/schemas.js';
import { reset } from '../src/storage/memory.js';

const DEBIT_ID = 'fa967ec9-5be2-4c26-a874-7eeeabfc6da8';
const CREDIT_ID = 'dbf17d00-8701-4c4e-9fc5-6ae33c324309';

// One cent above the cap in dollar terms
const ABOVE_CAP = MAX_AMOUNT_DOLLARS + 0.01;

afterEach(() => reset());

describe('amount cap validation', () => {
  describe('POST /accounts', () => {
    it('accepts an initial balance at the cap', async () => {
      const res = await request(app)
        .post('/accounts')
        .send({ direction: 'debit', balance: MAX_AMOUNT_DOLLARS });
      expect(res.status).toBe(201);
    });

    it('rejects an initial balance above the cap with 400 and a clear message', async () => {
      const res = await request(app)
        .post('/accounts')
        .send({ direction: 'debit', balance: ABOVE_CAP });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/\$90 trillion/);
    });
  });

  describe('POST /transactions', () => {
    beforeEach(async () => {
      await request(app).post('/accounts').send({ id: DEBIT_ID, direction: 'debit' });
      await request(app).post('/accounts').send({ id: CREDIT_ID, direction: 'credit' });
    });

    it('accepts entry amounts at the cap', async () => {
      const res = await request(app).post('/transactions').send({
        entries: [
          { direction: 'debit', account_id: DEBIT_ID, amount: MAX_AMOUNT_DOLLARS },
          { direction: 'credit', account_id: CREDIT_ID, amount: MAX_AMOUNT_DOLLARS },
        ],
      });
      expect(res.status).toBe(201);
    });

    it('rejects an entry amount above the cap with 400 and a clear message', async () => {
      const res = await request(app).post('/transactions').send({
        entries: [
          { direction: 'debit', account_id: DEBIT_ID, amount: ABOVE_CAP },
          { direction: 'credit', account_id: CREDIT_ID, amount: ABOVE_CAP },
        ],
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/\$90 trillion/);
    });
  });
});
