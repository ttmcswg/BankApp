import { OpenAPIRegistry, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  accountIdParamsSchema,
  accountSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  listAccountsResponseSchema
} from "../modules/accounts/accounts.schema";
import {
  accountTransactionParamsSchema,
  createTransactionSchema,
  listTransactionsResponseSchema,
  transactionSchema
} from "../modules/transactions/transactions.schema";
import { createTransferSchema, transferSchema } from "../modules/transfers/transfers.schema";
import {
  appErrorResponseSchema,
  healthResponseSchema,
  validationErrorResponseSchema
} from "../schemas/common.schema";

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const documentedCreateAccountSchema = createAccountSchema.openapi("CreateAccountBody", {
  example: { owner_name: "Alice", currency: "USD" }
});
const documentedCreateTransactionSchema = createTransactionSchema.openapi(
  "CreateTransactionBody",
  {
    example: {
      type: "DEBIT",
      amount: 25.5,
      description: "Groceries",
      idempotency_key: "client-unique-key-1"
    }
  }
);
const documentedCreateTransferSchema = createTransferSchema.openapi("CreateTransferBody", {
  example: {
    from_account_id: "f7765a3d-59f6-4102-9580-f76fb705b82e",
    to_account_id: "7d4fa3db-8414-4f70-bdbe-c3d4dadf6438",
    amount: 15.25,
    description: "Shared lunch",
    idempotency_key: "transfer-key-1"
  }
});

const documentedAccountSchema = accountSchema.openapi("Account", {
  example: {
    id: "8e6e7d67-b9a3-4015-9de8-2e812fdbe514",
    owner_name: "Alice",
    currency: "USD",
    balance: "150.2500",
    created_at: "2026-01-01T00:00:00.000Z"
  }
});
const documentedTransactionSchema = transactionSchema.openapi("Transaction", {
  example: {
    id: "04f2adb4-3a89-44bc-b7f8-eb4dd67beaec",
    account_id: "8e6e7d67-b9a3-4015-9de8-2e812fdbe514",
    type: "DEBIT",
    amount: "25.5000",
    description: "Groceries",
    external_idempotency_key: "client-unique-key-1",
    idempotency_hash: "sha256hash",
    transfer_id: null,
    created_at: "2026-01-01T00:00:00.000Z"
  }
});
const documentedTransferSchema = transferSchema.openapi("Transfer", {
  example: {
    id: "3b677a11-ef17-4cab-a99d-5fe91326d12b",
    from_account_id: "f7765a3d-59f6-4102-9580-f76fb705b82e",
    to_account_id: "7d4fa3db-8414-4f70-bdbe-c3d4dadf6438",
    amount: "15.2500",
    description: "Shared lunch",
    external_idempotency_key: "transfer-key-1",
    idempotency_hash: "sha256hash",
    created_at: "2026-01-01T00:00:00.000Z"
  }
});
const documentedValidationErrorSchema = validationErrorResponseSchema.openapi(
  "ValidationErrorResponse",
  {
    example: {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: "amount", code: "invalid_type", message: "amount must be a number" }]
      }
    }
  }
);
const documentedAppErrorSchema = appErrorResponseSchema.openapi("ErrorResponse", {
  example: {
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Account not found"
    }
  }
});

const commonErrorResponses = {
  400: {
    description: "Request validation failed",
    content: {
      "application/json": {
        schema: documentedValidationErrorSchema
      }
    }
  },
  500: {
    description: "Unexpected server error",
    content: {
      "application/json": {
        schema: documentedAppErrorSchema
      }
    }
  }
} as const;

registry.registerPath({
  method: "get",
  path: "/health",
  operationId: "healthCheck",
  summary: "Health check",
  tags: ["System"],
  responses: {
    200: {
      description: "Service health status",
      content: {
        "application/json": {
          schema: healthResponseSchema.openapi("HealthResponse")
        }
      }
    }
  }
});

registry.registerPath({
  method: "get",
  path: "/api/accounts",
  operationId: "listAccounts",
  summary: "List accounts",
  tags: ["Accounts"],
  request: {
    query: listAccountsQuerySchema.openapi("ListAccountsQuery", {
      description: "Optional account list filters",
      example: { owner_name: "alice" }
    })
  },
  responses: {
    200: {
      description: "Accounts list",
      content: {
        "application/json": {
          schema: listAccountsResponseSchema.openapi("ListAccountsResponse")
        }
      }
    },
    ...commonErrorResponses
  }
});

registry.registerPath({
  method: "post",
  path: "/api/accounts",
  operationId: "createAccount",
  summary: "Create account",
  tags: ["Accounts"],
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: documentedCreateAccountSchema
        }
      }
    }
  },
  responses: {
    201: {
      description: "Account created",
      content: {
        "application/json": {
          schema: documentedAccountSchema
        }
      }
    },
    ...commonErrorResponses
  }
});

registry.registerPath({
  method: "get",
  path: "/api/accounts/{id}",
  operationId: "getAccountById",
  summary: "Get account by id",
  tags: ["Accounts"],
  request: {
    params: accountIdParamsSchema.openapi("AccountIdParams")
  },
  responses: {
    200: {
      description: "Account details",
      content: {
        "application/json": {
          schema: documentedAccountSchema
        }
      }
    },
    404: {
      description: "Account not found",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    ...commonErrorResponses
  }
});

registry.registerPath({
  method: "get",
  path: "/api/accounts/{id}/transactions",
  operationId: "listAccountTransactions",
  summary: "List transactions for account",
  tags: ["Accounts", "Transactions"],
  request: {
    params: accountTransactionParamsSchema.openapi("AccountTransactionsByAccountParams")
  },
  responses: {
    200: {
      description: "Transactions list",
      content: {
        "application/json": {
          schema: listTransactionsResponseSchema.openapi("ListTransactionsResponse")
        }
      }
    },
    404: {
      description: "Account not found",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    ...commonErrorResponses
  }
});

registry.registerPath({
  method: "post",
  path: "/api/accounts/{id}/transactions",
  operationId: "createAccountTransaction",
  summary: "Create transaction for account",
  tags: ["Accounts", "Transactions"],
  request: {
    params: accountTransactionParamsSchema.openapi("CreateAccountTransactionParams"),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: documentedCreateTransactionSchema
        }
      }
    }
  },
  responses: {
    200: {
      description: "Idempotent replay response",
      content: {
        "application/json": {
          schema: documentedTransactionSchema
        }
      }
    },
    201: {
      description: "Transaction created",
      content: {
        "application/json": {
          schema: documentedTransactionSchema
        }
      }
    },
    404: {
      description: "Account not found",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    409: {
      description: "Idempotency conflict",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    ...commonErrorResponses
  }
});

registry.registerPath({
  method: "post",
  path: "/api/transfers",
  operationId: "createTransfer",
  summary: "Create transfer",
  tags: ["Transfers"],
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: documentedCreateTransferSchema
        }
      }
    }
  },
  responses: {
    200: {
      description: "Idempotent replay response",
      content: {
        "application/json": {
          schema: documentedTransferSchema
        }
      }
    },
    201: {
      description: "Transfer created",
      content: {
        "application/json": {
          schema: documentedTransferSchema
        }
      }
    },
    404: {
      description: "Account not found",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    409: {
      description: "Idempotency conflict",
      content: {
        "application/json": {
          schema: documentedAppErrorSchema
        }
      }
    },
    ...commonErrorResponses
  }
});

export { registry };
