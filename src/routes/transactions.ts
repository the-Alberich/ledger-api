import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { applyEntry, isBalanced } from '../engine/ledger.js';
import { BadRequestError, ConflictError, NotFoundError, UnprocessableError } from '../errors.js';
import { CreateTransactionSchema, paramIdSchema } from '../schemas.js';
import { serializeTransaction } from '../serializers.js';
import { accounts, transactions } from '../storage/memory.js';
import type { Entry } from '../types.js';

const router = Router();

router.post('/', (req, res, next) => {
  const result = CreateTransactionSchema.safeParse(req.body);
  if (!result.success) {
    return next(new BadRequestError(result.error.issues[0].message));
  }

  const data = result.data;
  const transactionId = data.id ?? uuidv4();

  if (transactions.has(transactionId)) {
    return next(new ConflictError(`Transaction with id '${transactionId}' already exists`));
  }

  // Verify all referenced accounts exist before touching any balances.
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
  for (const entry of data.entries) {
    if (!accounts.has(entry.account_id)) {
      return next(new NotFoundError(`Account '${entry.account_id}' not found`));
    }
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
    return next(new UnprocessableError('Transaction entries do not balance: sum of debits must equal sum of credits'));
  }

  // Atomicity: all validations passed before this point. We now apply every
  // entry in a single pass. There is no partial-failure scenario below — if
  // execution reaches here, all accounts exist and the transaction is balanced.
  const entries: Entry[] = data.entries.map((e) => ({
    id: e.id ?? uuidv4(),
    direction: e.direction,
    amount: e.amount,
    account_id: e.account_id,
  }));

  for (const entry of entries) {
    const account = accounts.get(entry.account_id);
    if (!account) {
      // Unreachable: all account_ids were validated above. If this throws,
      // it is an invariant violation — a programming error, not a client error.
      throw new Error(`Invariant violation: account '${entry.account_id}' not found`);
    }
    account.balance = applyEntry(account.direction, entry.direction, account.balance, entry.amount);
  }

  const transaction = {
    id: transactionId,
    entries,
    ...(data.name !== undefined && { name: data.name }),
  };

  transactions.set(transaction.id, transaction);
  return res.status(201).json(serializeTransaction(transaction));
});

router.get('/:id', (req, res, next) => {
  const parseResult = paramIdSchema.safeParse(req.params.id);
  if (!parseResult.success) {
    return next(new BadRequestError(parseResult.error.issues[0].message));
  }

  const transaction = transactions.get(req.params.id);
  if (!transaction) {
    return next(new NotFoundError(`Transaction '${req.params.id}' not found`));
  }
  return res.json(serializeTransaction(transaction));
});

export default router;
