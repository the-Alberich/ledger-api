import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import pinoHttp from 'pino-http';
import { AppError } from './errors.js';
import logger from './logger.js';
import accountsRouter from './routes/accounts.js';
import transactionsRouter from './routes/transactions.js';

const app = express();

app.use(express.json());

// HTTP request/response logging. Logs on response finish, so the log line
// includes method, url, status code, and response time. Log level follows
// the response status: 5xx → error, 4xx → warn, 2xx/3xx → info.
app.use(
  pinoHttp({
    logger,
    customLogLevel: (_req, res, err) => {
      if (err ?? res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  }),
);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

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
    // 5xx AppErrors (none currently defined, but guarded for future additions)
    if (err.status >= 500) logger.error({ err }, err.message);
    return res.status(err.status).json({ error: err.message });
  }
  // Unexpected error — invariant violations, unhandled throws, etc.
  logger.error({ err }, 'Unexpected error');
  return res.status(500).json({ error: 'Internal server error' });
});

export default app;
