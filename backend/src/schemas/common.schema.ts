import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok")
});

export const errorDetailSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string()
});

export const validationErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.literal("VALIDATION_ERROR"),
    message: z.literal("Request validation failed"),
    details: z.array(errorDetailSchema)
  })
});

export const appErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string()
  })
});
