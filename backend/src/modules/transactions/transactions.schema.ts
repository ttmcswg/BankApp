import { z } from "zod";

const amountSchema = z
  .number({ invalid_type_error: "amount must be a number" })
  .positive("amount must be positive")
  .refine((value) => Number.isFinite(value), "amount must be finite")
  .refine(
    (value) => Number.isInteger(Math.round(value * 100)) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-9,
    "amount must have at most 2 decimal places"
  );

export const createTransactionSchema = z.object({
  type: z.enum(["CREDIT", "DEBIT"]),
  amount: amountSchema,
  description: z.string().trim().min(1, "description is required"),
  idempotency_key: z.string().trim().min(1).optional()
});

export const accountTransactionParamsSchema = z.object({
  id: z.string().uuid("id must be a valid UUID")
});

export const transactionSchema = z.object({
  id: z.string().uuid(),
  account_id: z.string().uuid(),
  type: z.enum(["CREDIT", "DEBIT"]),
  amount: z.string(),
  description: z.string(),
  external_idempotency_key: z.string().nullable(),
  idempotency_hash: z.string().nullable(),
  transfer_id: z.string().uuid().nullable(),
  created_at: z.string()
});

export const listTransactionsResponseSchema = z.array(transactionSchema);

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type AccountTransactionParams = z.infer<typeof accountTransactionParamsSchema>;
