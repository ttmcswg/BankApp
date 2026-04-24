import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate";
import {
  accountIdParamsSchema,
  createAccountSchema,
  listAccountsQuerySchema
} from "./accounts.schema";
import {
  accountTransactionParamsSchema,
  createTransactionSchema
} from "../transactions/transactions.schema";
import { transactionsService } from "../transactions/transactions.service";
import { accountsService } from "./accounts.service";

const router = Router();

router.get("/", validate({ query: listAccountsQuerySchema }), async (req, res, next) => {
  try {
    const { owner_name } = req.query as z.infer<typeof listAccountsQuerySchema>;
    const accounts = await accountsService.listAccounts({ owner_name });
    res.status(200).json(accounts);
  } catch (error) {
    next(error);
  }
});

router.post("/", validate({ body: createAccountSchema }), async (req, res, next) => {
  try {
    const payload = req.body as z.infer<typeof createAccountSchema>;
    const account = await accountsService.createAccount(payload);
    res.status(201).json(account);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", validate({ params: accountIdParamsSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof accountIdParamsSchema>;
    const account = await accountsService.getAccount(id);
    res.status(200).json(account);
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:id/transactions",
  validate({ params: accountIdParamsSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof accountIdParamsSchema>;
      const transactions = await transactionsService.listTransactionsForAccount(id);
      res.status(200).json(transactions);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:id/transactions",
  validate({ params: accountTransactionParamsSchema, body: createTransactionSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof accountTransactionParamsSchema>;
      const payload = req.body as z.infer<typeof createTransactionSchema>;
      const transaction = await transactionsService.createTransaction(id, payload);
      res.status(transaction.replayed ? 200 : 201).json(transaction.transaction);
    } catch (error) {
      next(error);
    }
  }
);

export { router as accountsRouter };
