import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors.js';
import adminRouter from './routes/admin.js';
import accountsRouter from './routes/accounts.js';
import transactionsRouter from './routes/transactions.js';

const app = express();

app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/admin', adminRouter);
app.use('/accounts', accountsRouter);
app.use('/transactions', transactionsRouter);

// Centralized error handler. All routes signal failures by calling next(err)
// with an AppError subclass. This keeps route handlers free of status-code
// decisions and ensures a consistent response envelope across the entire API.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // express.json() throws a SyntaxError on malformed request bodies
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON' });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message });
  }
  return res.status(500).json({ error: 'Internal server error' });
});

export default app;
