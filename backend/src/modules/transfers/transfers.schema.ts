import { z } from "zod";

const amountSchema = z
  .number({ invalid_type_error: "amount must be a number" })
  .positive("amount must be positive")
  .refine((value) => Number.isFinite(value), "amount must be finite")
  .refine((value) => /^\d+(\.\d{1,2})?$/.test(String(value)), "amount must have at most 2 decimal places");

export const createTransferSchema = z.object({
  from_account_id: z.string().uuid("from_account_id must be a valid UUID"),
  to_account_id: z.string().uuid("to_account_id must be a valid UUID"),
  amount: amountSchema,
  description: z.string().min(1, "description is required"),
  idempotency_key: z.string().min(1).optional()
});

export const transferSchema = z.object({
  id: z.string().uuid(),
  from_account_id: z.string().uuid(),
  to_account_id: z.string().uuid(),
  amount: z.string(),
  description: z.string(),
  external_idempotency_key: z.string().nullable(),
  idempotency_hash: z.string().nullable(),
  created_at: z.string()
});

export type CreateTransferInput = z.infer<typeof createTransferSchema>;
