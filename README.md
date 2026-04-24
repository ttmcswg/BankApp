# BankApp

Bank account ledger exercise with transaction-safe transfers and idempotent operations.

## Quick Start

### With Docker (recommended)

Create a root `.env` from the Docker template:

```bash
cp .env.example .env
```

```bash
docker compose up --build
```

- API: `http://localhost:3000`
- UI: `http://localhost:3000`

### Local Development

Prerequisites:

- Node.js 20+
- PostgreSQL 15+

Copy environment templates:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

1. Start Postgres:

```bash
docker compose up -d postgres
```

1. Backend:

```bash
cd backend
npm install
npm run migrate
npm run dev
```

1. Frontend:

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` and proxies `/api` to `http://localhost:3000`.

## Environment Variables

### Docker Compose (`.env` at project root)

Used by `docker-compose.yml` via `${...}` interpolation:

- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB`
- `DATABASE_URL`DEBIT
- `PORT`
- `NODE_ENV`

Start from `.env.example` and override values per environment.
Compose is configured in strict mode (`:?`), so startup fails immediately if any required variable is missing.

### Backend (`backend/.env`)

- `DATABASE_URL`: Postgres connection string (used when `NODE_ENV !== "test"`).
- `TEST_DATABASE_URL`: test DB connection string (used when `NODE_ENV === "test"`; Jest sets this automatically).
- `PORT`: API port (default `3000`).
- `NODE_ENV`: `development` / `production` / `test`.
- `CORS_ORIGINS`: comma-separated list of allowed browser origins (default `http://localhost:5173`).
- `DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT_MS`, `DB_POOL_CONN_TIMEOUT_MS`: optional pg pool tuning.

### Frontend (`frontend/.env`)

- `VITE_API_URL`: backend base URL (optional; defaults to `http://localhost:3000`)

## Running Tests

Use a dedicated test database. Jest automatically sets `NODE_ENV=test`, which switches the pg pool to `TEST_DATABASE_URL`:

```bash
cd backend
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/bankapp_test npm test
```

`bankapp_test` must exist. If you're using the provided compose file, create it once with:

```bash
docker exec -it bankapp-postgres psql -U postgres -c "CREATE DATABASE bankapp_test;"
```

## API Reference

OpenAPI docs are now served by the backend and generated from the same Zod schemas used for request validation.

- Swagger UI: `http://localhost:3000/docs`
- Raw OpenAPI JSON: `http://localhost:3000/docs/schema`
- Spec behavior: generated at startup from Zod definitions in `backend/src/modules/*/*.schema.ts` and registered in `backend/src/openapi/registry.ts`

### Add New Endpoint (Zod + OpenAPI Single Source)

1. Define endpoint contracts in the module schema file (`params`, `query`, `body`, success response).
2. Apply `validate({ params, query, body })` in the route and use `z.infer<typeof schema>` for typed handler inputs.
3. Keep route handlers thin and pass parsed data into the service layer.
4. Register the route in `backend/src/openapi/registry.ts` using the same Zod schemas.
5. Confirm `/docs/schema` includes the new path and run backend tests.

### `POST /api/accounts`

- Method: `POST`
- Path: `/api/accounts`
- Request body example:

```json
{
  "owner_name": "Alice",
  "currency": "USD"
}
```

- Success response example (`201`):

```json
{
  "id": "uuid",
  "owner_name": "Alice",
  "currency": "USD",
  "balance": "0.0000",
  "created_at": "2026-01-01T00:00:00.000Z"
}
```

- Possible error responses (`400`):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "path": "owner_name", "code": "too_small", "message": "owner_name is required" }
    ]
  }
}
```

### `GET /api/accounts`

- Method: `GET`
- Path: `/api/accounts`
- Request body example: none
- Query example: `/api/accounts?owner_name=alice`
- Success response example (`200`):

```json
[
  {
    "id": "uuid",
    "owner_name": "Alice",
    "currency": "USD",
    "balance": "100.0000",
    "created_at": "2026-01-01T00:00:00.000Z"
  }
]
```

- Possible error responses (`500`):

```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_SERVER_ERROR",
    "message": "An unexpected error occurred"
  }
}
```

### `GET /api/accounts/:id`

- Method: `GET`
- Path: `/api/accounts/:id`
- Request body example: none
- Path param example: `/api/accounts/8e6e7d67-b9a3-4015-9de8-2e812fdbe514`
- Success response example (`200`):

```json
{
  "id": "8e6e7d67-b9a3-4015-9de8-2e812fdbe514",
  "owner_name": "Alice",
  "currency": "USD",
  "balance": "150.2500",
  "created_at": "2026-01-01T00:00:00.000Z"
}
```

- Possible error responses:

`400 VALIDATION_ERROR` when `id` is not a UUID:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "id", "code": "invalid_string", "message": "id must be a valid UUID" }]
  }
}
```

`404 NOT_FOUND` when the account does not exist:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Account not found"
  }
}
```

### `GET /api/accounts/:id/transactions`

- Method: `GET`
- Path: `/api/accounts/:id/transactions`
- Request body example: none
- Path param example: `/api/accounts/8e6e7d67-b9a3-4015-9de8-2e812fdbe514/transactions`
- Success response example (`200`):

```json
[
  {
    "id": "uuid",
    "account_id": "uuid",
    "type": "CREDIT",
    "amount": "50.0000",
    "description": "Payroll",
    "external_idempotency_key": null,
    "idempotency_hash": null,
    "transfer_id": null,
    "created_at": "2026-01-01T00:00:00.000Z"
  }
]
```

- Possible error responses:

`400 VALIDATION_ERROR` or `404 NOT_FOUND` (same shapes as `GET /api/accounts/:id`).

### `POST /api/accounts/:id/transactions`

- Method: `POST`
- Path: `/api/accounts/:id/transactions`
- Request body example:

```json
{
  "type": "DEBIT",
  "amount": 25.5,
  "description": "Groceries",
  "idempotency_key": "client-unique-key-1"
}
```

- Success response example (`201` first request, `200` replay):

```json
{
  "id": "uuid",
  "account_id": "uuid",
  "type": "DEBIT",
  "amount": "25.5000",
  "description": "Groceries",
  "external_idempotency_key": "client-unique-key-1",
  "idempotency_hash": "sha256hash",
  "transfer_id": null,
  "created_at": "2026-01-01T00:00:00.000Z"
}
```

- Possible error responses:

`400 VALIDATION_ERROR`:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "amount", "code": "too_small", "message": "amount must be positive" }]
  }
}
```

`422 INSUFFICIENT_FUNDS`:

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_FUNDS",
    "message": "Account balance of 45.00 USD is insufficient for debit of 100.00"
  }
}
```

`409 CONFLICT`:

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Idempotency key reused with different payload"
  }
}
```

### `POST /api/transfers`

- Method: `POST`
- Path: `/api/transfers`
- Request body example:

```json
{
  "from_account_id": "uuid",
  "to_account_id": "uuid",
  "amount": 15.25,
  "description": "Shared lunch",
  "idempotency_key": "transfer-key-1"
}
```

- Success response example (`201` first request, `200` replay):

```json
{
  "id": "uuid",
  "from_account_id": "uuid",
  "to_account_id": "uuid",
  "amount": "15.2500",
  "description": "Shared lunch",
  "external_idempotency_key": "transfer-key-1",
  "idempotency_hash": "sha256hash",
  "created_at": "2026-01-01T00:00:00.000Z"
}
```

- Possible error responses:

`400 VALIDATION_ERROR` (same-account transfer, missing fields, etc.):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Cannot transfer to the same account"
  }
}
```

`404 NOT_FOUND`:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Source account not found"
  }
}
```

`422 INSUFFICIENT_FUNDS`:

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_FUNDS",
    "message": "Account balance of 5.00 USD is insufficient for transfer of 30.00"
  }
}
```

`422 CURRENCY_MISMATCH`:

```json
{
  "success": false,
  "error": {
    "code": "CURRENCY_MISMATCH",
    "message": "Cannot transfer between accounts with different currencies"
  }
}
```

`409 CONFLICT`:

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Idempotency key reused with different payload"
  }
}
```

All error responses share this envelope:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": []
  }
}
```

`details` is only present on `VALIDATION_ERROR`.

### HTTP status codes used


| Code                                           | When                                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `400 VALIDATION_ERROR`                         | Request body / params / query fails Zod validation, or a business invariant that's structurally invalid (e.g. transferring to the same account). |
| `404 NOT_FOUND`                                | Account (or referenced resource) does not exist.                                                                                                 |
| `409 CONFLICT`                                 | Idempotency key reused with a different payload.                                                                                                 |
| `422 INSUFFICIENT_FUNDS` / `CURRENCY_MISMATCH` | Request is well-formed but violates a business rule.                                                                                             |
| `500 INTERNAL_SERVER_ERROR`                    | Unhandled error.                                                                                                                                 |


## Architecture Decisions

### Money handling

- Money is stored in PostgreSQL `NUMERIC(19,4)` to avoid floating-point drift.
- All arithmetic checks use `big.js`; no JavaScript float arithmetic is used for balances.

### Idempotency

- Client-provided idempotency keys are stored on the row (`external_idempotency_key`, `UNIQUE`).
- A deterministic `idempotency_hash` (SHA-256) is computed over the **effective business payload**: `{account_id, type, amount, description}` for transactions and `{from_account_id, to_account_id, amount, description}` for transfers.
- Reusing the same key with the **same** effective payload replays the original result with status `200`.
- Reusing the same key with a **different** effective payload returns `409 CONFLICT`.
- Concurrent duplicates are handled two ways, belt-and-suspenders:
  1. Inside the DB transaction we take `pg_advisory_xact_lock(hashtext(key))` so the existence-check and insert are serialized per key across workers.
  2. If a request still slips through (e.g. cold-start race), the Postgres `23505 unique_violation` on `external_idempotency_key` is caught, the existing row is re-read, and the request is resolved as a replay or `409`.

### Atomicity & Race Conditions

- All balance-changing operations run inside a single `BEGIN … COMMIT` via `withTransaction`.
- `SELECT … FOR UPDATE` serializes concurrent balance changes per account.
- Transfers lock both accounts in sorted UUID order (deterministic) to avoid deadlocks with parallel reverse transfers.
- `NUMERIC(19,4)` columns plus `big.js` arithmetic eliminate any floating-point error on money.
- Domain events are published **only after commit**, so a failed transaction never emits a phantom event.

### Transfer Modeling

- One transfer row models the business action.
- Two linked transaction rows (`DEBIT` + `CREDIT`) provide immutable ledger trace.
- `transfer_id` on transactions enables transfer-level auditing and reconciliation.

### Event System

- A typed `EventBus` wrapper around `node:events` publishes domain events **after** transaction commit.
- Subscribers are wrapped so a throwing or rejecting handler cannot crash the publisher; failures surface on the bus's `error` channel and are logged.
- `subscribe()` / `subscribeAll()` return an `unsubscribe()` function (handy for tests and for future broker replacement).
- Event types: `TRANSACTION_CREATED`, `TRANSFER_CREATED`.

## Assumptions & Scope

- Single-currency transfer per transfer operation (cross-currency blocked with `422 CURRENCY_MISMATCH`).
- Authentication / authorization is out of scope.
- No pagination is implemented for list endpoints.
- Event bus is in-process and non-durable — a real deployment would use the outbox pattern + a broker (see Future Improvements).
- `helmet` and `cors` are enabled by default; `morgan` request logging is skipped in `NODE_ENV=test` to keep test output clean.

## Tradeoffs

- SQL migrations are intentionally minimal (single file) to keep setup simple.
- Frontend is intentionally lightweight and read-focused for exercise scope.
- No caching layer is used to keep consistency semantics explicit.

## Future Improvements

- Add auth, RBAC, and tenant isolation.
- Add pagination/filtering/sorting for high-volume ledgers.
- Introduce durable event broker (Kafka/NATS/SQS) with outbox pattern.
- Generate typed SDK clients from the OpenAPI document.
- Add observability (metrics/tracing) and structured logs.

