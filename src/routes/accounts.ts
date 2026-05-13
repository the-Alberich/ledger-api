import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { BadRequestError, ConflictError, NotFoundError } from '../errors.js';
import { CreateAccountSchema, paramIdSchema } from '../schemas.js';
import { serializeAccount } from '../serializers.js';
import { accounts } from '../storage/memory.js';

const router = Router();

router.post('/', (req, res, next) => {
  const result = CreateAccountSchema.safeParse(req.body);
  if (!result.success) {
    return next(new BadRequestError(result.error.issues[0].message));
  }

  const data = result.data;
  const id = data.id ?? uuidv4();

  if (accounts.has(id)) {
    return next(new ConflictError(`Account with id '${id}' already exists`));
  }

  const account = {
    id,
    direction: data.direction,
    balance: data.balance,
    ...(data.name !== undefined && { name: data.name }),
  };

  accounts.set(id, account);
  return res.status(201).json(serializeAccount(account));
});

router.get('/:id', (req, res, next) => {
  const parseResult = paramIdSchema.safeParse(req.params.id);
  if (!parseResult.success) {
    return next(new BadRequestError(parseResult.error.issues[0].message));
  }

  const account = accounts.get(req.params.id);
  if (!account) {
    return next(new NotFoundError(`Account '${req.params.id}' not found`));
  }
  return res.json(serializeAccount(account));
});

export default router;
