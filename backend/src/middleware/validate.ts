import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z, type AnyZodObject, type ZodTypeAny } from "zod";

interface ValidationSchemas {
  params?: AnyZodObject;
  query?: AnyZodObject;
  body?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        next(error);
        return;
      }
      next(error);
    }
  };
}
