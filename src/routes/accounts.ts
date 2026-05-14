import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { BadRequestError, ConflictError, NotFoundError } from '../errors.js';
import { CreateAccountSchema, paramIdSchema } from '../schemas.js';
import { serializeAccount } from '../serializers.js';
import { getStore } from '../storage/index.js';
import { asyncHandler } from '../util/asyncHandler.js';

const router = Router();

router.post(
  '/',
  asyncHandler(async (req, res, next) => {
    const result = CreateAccountSchema.safeParse(req.body);
    if (!result.success) {
      return next(new BadRequestError(result.error.issues[0].message));
    }

    const data = result.data;
    const id = data.id ?? uuidv4();
    const store = getStore();

    if (await store.hasAccount(id)) {
      return next(new ConflictError(`Account with id '${id}' already exists`));
    }

    const account = {
      id,
      direction: data.direction,
      balance: data.balance,
      ...(data.name !== undefined && { name: data.name }),
    };

    await store.createAccount(account);
    return res.status(201).json(serializeAccount(account));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res, next) => {
    const parseResult = paramIdSchema.safeParse(req.params.id);
    if (!parseResult.success) {
      return next(new BadRequestError(parseResult.error.issues[0].message));
    }

    const account = await getStore().getAccount(req.params.id);
    if (!account) {
      return next(new NotFoundError(`Account '${req.params.id}' not found`));
    }
    return res.json(serializeAccount(account));
  }),
);

export default router;
