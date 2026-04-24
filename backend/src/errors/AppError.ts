export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class InsufficientFundsError extends AppError {
  constructor(message = "Insufficient funds") {
    super(422, "INSUFFICIENT_FUNDS", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflict detected") {
    super(409, "CONFLICT", message);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed") {
    super(400, "VALIDATION_ERROR", message);
  }
}

/**
 * Business-rule violation: the request is syntactically valid but cannot be
 * processed (e.g. cross-currency transfer). Distinct from VALIDATION_ERROR
 * so clients can differentiate input shape from business semantics.
 */
export class UnprocessableError extends AppError {
  constructor(code: string, message: string) {
    super(422, code, message);
  }
}
