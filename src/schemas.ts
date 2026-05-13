import { z } from 'zod';
import { config } from './config.js';

const direction = z.enum(['debit', 'credit']);

/**
 * Convert decimal dollar input to integer cents for internal storage.
 * Math.round handles floating-point imprecision in the input itself
 * (e.g. a client sending 0.1 + 0.2 = 0.30000000000000004 rounds to 30 cents).
 */
const dollarsToCents = (dollars: number): number => Math.round(dollars * 100);

/**
 * Maximum supported dollar amount per entry or initial balance.
 *
 * Amounts are stored as integer cents. JavaScript's Number.MAX_SAFE_INTEGER
 * (~9 quadrillion) is the largest integer that can be represented exactly in
 * IEEE 754 double precision. Dividing by 100 gives the maximum safe dollar
 * amount (~$90.07 trillion). We cap at $90 trillion — a clean round number
 * safely below that threshold — to prevent silent precision loss in cent
 * arithmetic for amounts near the boundary.
 */
export const MAX_AMOUNT_DOLLARS = 90_000_000_000_000;
const MAX_AMOUNT_MESSAGE = 'Amount exceeds maximum supported value of $90 trillion';

/**
 * ID schema: UUID-format in strict mode (default), any non-empty string up to
 * 255 characters in permissive mode. Controlled by ID_VALIDATION env var.
 * Also used for path parameter validation — see paramIdSchema below.
 */
const idSchema =
  config.idValidation === 'uuid'
    ? z.string().uuid('id must be a valid UUID')
    : z.string().min(1, 'id must not be empty').max(255, 'id must not exceed 255 characters');

/**
 * Validates path parameter IDs (e.g. GET /accounts/:id).
 * Enforces the same format constraint as body id fields so the two modes
 * stay in sync: in uuid mode, non-UUID path params return 400; in any mode,
 * any non-empty string is accepted.
 */
export const paramIdSchema = idSchema;

export const CreateAccountSchema = z.object({
  id: idSchema.optional(),
  name: z.string().optional(),
  balance: z
    .number()
    .nonnegative()
    .max(MAX_AMOUNT_DOLLARS, MAX_AMOUNT_MESSAGE)
    .default(0)
    .transform(dollarsToCents),
  direction,
});

export const CreateTransactionSchema = z.object({
  id: idSchema.optional(),
  name: z.string().optional(),
  entries: z
    .array(
      z.object({
        id: idSchema.optional(),
        direction,
        amount: z
          .number()
          .positive()
          .max(MAX_AMOUNT_DOLLARS, MAX_AMOUNT_MESSAGE)
          .transform(dollarsToCents),
        account_id: idSchema,
      }),
    )
    .min(2, 'A transaction must have at least two entries'),
});

export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;
export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;
