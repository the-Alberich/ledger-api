import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { reset } from '../src/storage/memory.js';

afterEach(() => reset());

describe('POST /accounts', () => {
  it('creates an account with generated id', async () => {
    const res = await request(app)
      .post('/accounts')
      .send({ direction: 'debit' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ direction: 'debit', balance: 0 });
    expect(typeof res.body.id).toBe('string');
  });

  it('creates an account with provided id and name', async () => {
    const res = await request(app)
      .post('/accounts')
      .send({ id: '71cde2aa-b9bc-496a-a6f1-34964d05e6fd', name: 'test3', direction: 'debit' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: '71cde2aa-b9bc-496a-a6f1-34964d05e6fd',
      name: 'test3',
      direction: 'debit',
      balance: 0,
    });
  });

  it('creates an account with an initial balance', async () => {
    const res = await request(app)
      .post('/accounts')
      .send({ direction: 'credit', balance: 500 });

    expect(res.status).toBe(201);
    expect(res.body.balance).toBe(500);
  });

  it('returns 400 when direction is missing', async () => {
    const res = await request(app).post('/accounts').send({ name: 'bad' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when direction is invalid', async () => {
    const res = await request(app).post('/accounts').send({ direction: 'sideways' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 409 when account id already exists', async () => {
    const payload = { id: '71cde2aa-b9bc-496a-a6f1-34964d05e6fd', direction: 'debit' };
    await request(app).post('/accounts').send(payload);
    const res = await request(app).post('/accounts').send(payload);
    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty('error');
  });
});

describe('GET /accounts/:id', () => {
  it('returns an existing account', async () => {
    await request(app)
      .post('/accounts')
      .send({ id: 'fa967ec9-5be2-4c26-a874-7eeeabfc6da8', direction: 'credit' });

    const res = await request(app).get('/accounts/fa967ec9-5be2-4c26-a874-7eeeabfc6da8');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('fa967ec9-5be2-4c26-a874-7eeeabfc6da8');
  });

  it('returns 404 for unknown account', async () => {
    const res = await request(app).get('/accounts/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 for a malformed (non-UUID) id in the path', async () => {
    const res = await request(app).get('/accounts/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
});
