import { z } from 'zod';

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

export const CreateAccountSchema = z.object({
  id: z.string().uuid().optional(),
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
  id: z.string().uuid().optional(),
  name: z.string().optional(),
  entries: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        direction,
        amount: z
          .number()
          .positive()
          .max(MAX_AMOUNT_DOLLARS, MAX_AMOUNT_MESSAGE)
          .transform(dollarsToCents),
        account_id: z.string().uuid(),
      }),
    )
    .min(2, 'A transaction must have at least two entries'),
});

export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;
export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;
