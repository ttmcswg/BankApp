CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS accounts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_name   TEXT NOT NULL CHECK (length(trim(owner_name)) > 0),
  currency     CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  balance      NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transfers (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_account_id          UUID NOT NULL REFERENCES accounts(id),
  to_account_id            UUID NOT NULL REFERENCES accounts(id),
  amount                   NUMERIC(19,4) NOT NULL CHECK (amount > 0),
  description              TEXT NOT NULL,
  external_idempotency_key TEXT UNIQUE,
  idempotency_hash         TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT transfers_distinct_accounts CHECK (from_account_id <> to_account_id)
);

CREATE TABLE IF NOT EXISTS transactions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id               UUID NOT NULL REFERENCES accounts(id),
  type                     TEXT NOT NULL CHECK (type IN ('CREDIT', 'DEBIT')),
  amount                   NUMERIC(19,4) NOT NULL CHECK (amount > 0),
  description              TEXT NOT NULL,
  external_idempotency_key TEXT UNIQUE,
  idempotency_hash         TEXT,
  transfer_id              UUID REFERENCES transfers(id),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_transfer_id ON transactions(transfer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(external_idempotency_key);
CREATE INDEX IF NOT EXISTS idx_transfers_idempotency ON transfers(external_idempotency_key);
