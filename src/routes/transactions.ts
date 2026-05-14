import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { applyEntry, isBalanced } from '../engine/ledger.js';
import { BadRequestError, ConflictError, NotFoundError, UnprocessableError } from '../errors.js';
import { CreateTransactionSchema, paramIdSchema } from '../schemas.js';
import { serializeTransaction } from '../serializers.js';
import { getStore } from '../storage/index.js';
import type { Account, Entry } from '../types.js';
import { asyncHandler } from '../util/asyncHandler.js';

const router = Router();

router.post(
  '/',
  asyncHandler(async (req, res, next) => {
    const result = CreateTransactionSchema.safeParse(req.body);
    if (!result.success) {
      return next(new BadRequestError(result.error.issues[0].message));
    }

    const data = result.data;
    const transactionId = data.id ?? uuidv4();
    const store = getStore();

    if (await store.hasTransaction(transactionId)) {
      return next(new ConflictError(`Transaction with id '${transactionId}' already exists`));
    }

    // Verify all referenced accounts exist and fetch them for balance computation.
    // De-duplicate: if the same account_id appears in multiple entries, fetch once.
    //
    // Status code rationale — 404 vs 422 for unknown account_id:
    //
    //   Case for 422 (Unprocessable Entity): The request is structurally valid —
    //   account_id is a well-formed UUID and entries are correctly typed. The failure
    //   is semantic: a valid-looking reference to a non-existent resource. RFC 9110
    //   defines 422 for requests that are syntactically correct but semantically invalid.
    //
    //   Case for 404 (Not Found): The client referenced a resource that does not exist.
    //   From the client's perspective this is the same situation as GET /accounts/:id
    //   returning 404 — the account simply isn't there. 404 is more actionable: the
    //   client knows exactly what to fix (create the account first).
    //
    //   Decision: 404. The resource genuinely does not exist and 404 communicates that
    //   clearly regardless of the nesting context. Consistency with GET /accounts/:id
    //   reduces surprise.
    const accountMap = new Map<string, Account>();
    for (const entry of data.entries) {
      if (accountMap.has(entry.account_id)) continue;
      const account = await store.getAccount(entry.account_id);
      if (!account) {
        return next(new NotFoundError(`Account '${entry.account_id}' not found`));
      }
      accountMap.set(entry.account_id, account);
    }

    // Enforce the double-entry balancing rule.
    //
    // Status code rationale — 422 vs 400 for unbalanced entries:
    //
    //   Case for 400 (Bad Request): The request fails to satisfy the API contract.
    //   An unbalanced transaction is categorically invalid input; some argue this
    //   makes it no different from a missing required field.
    //
    //   Case for 422 (Unprocessable Entity): The request is structurally valid —
    //   entries are well-typed, amounts are positive, accounts exist. The failure is
    //   a business rule (double-entry balancing), not a malformed request. RFC 9110
    //   reserves 422 for exactly this case.
    //
    //   Decision: 422. The input is well-formed; a domain rule rejects it. Using 400
    //   for both schema failures and business rule failures conflates two distinct
    //   error categories that clients may want to handle differently.
    if (!isBalanced(data.entries)) {
      return next(
        new UnprocessableError(
          'Transaction entries do not balance: sum of debits must equal sum of credits',
        ),
      );
    }

    // Atomicity: all validations passed before this point. Build the entry
    // objects and compute new balances; then commit in a single atomic operation.
    const entries: Entry[] = data.entries.map((e) => ({
      id: e.id ?? uuidv4(),
      direction: e.direction,
      amount: e.amount,
      account_id: e.account_id,
    }));

    // Compute new balances, accumulating across entries that share an account.
    const newBalances = new Map<string, number>();
    for (const entry of entries) {
      const account = accountMap.get(entry.account_id);
      if (!account) {
        // Unreachable: every account_id was validated above.
        throw new Error(`Invariant violation: account '${entry.account_id}' not found`);
      }
      const current = newBalances.get(entry.account_id) ?? account.balance;
      newBalances.set(entry.account_id, applyEntry(account.direction, entry.direction, current, entry.amount));
    }

    const balanceUpdates = Array.from(newBalances.entries()).map(([accountId, newBalance]) => ({
      accountId,
      newBalance,
    }));

    const transaction = {
      id: transactionId,
      entries,
      ...(data.name !== undefined && { name: data.name }),
    };

    await store.commitTransaction(transaction, balanceUpdates);
    return res.status(201).json(serializeTransaction(transaction));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res, next) => {
    const parseResult = paramIdSchema.safeParse(req.params.id);
    if (!parseResult.success) {
      return next(new BadRequestError(parseResult.error.issues[0].message));
    }

    const transaction = await getStore().getTransaction(req.params.id);
    if (!transaction) {
      return next(new NotFoundError(`Transaction '${req.params.id}' not found`));
    }
    return res.json(serializeTransaction(transaction));
  }),
);

export default router;
