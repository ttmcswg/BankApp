import { z } from "zod";

export const createAccountSchema = z
  .object({
    owner_name: z.string().trim().min(1, "owner_name is required"),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/, "currency must be exactly 3 uppercase letters")
  })
  .strict();

export const listAccountsQuerySchema = z.object({
  owner_name: z.string().optional()
});

export const accountIdParamsSchema = z.object({
  id: z.string().uuid("id must be a valid UUID")
});

export const accountSchema = z.object({
  id: z.string().uuid(),
  owner_name: z.string(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  balance: z.string(),
  created_at: z.string()
});

export const listAccountsResponseSchema = z.array(accountSchema);

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type AccountIdParams = z.infer<typeof accountIdParamsSchema>;
