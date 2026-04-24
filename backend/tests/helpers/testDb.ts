import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "../../src/db/client";

let initialized = false;

export async function setupTestDb(): Promise<void> {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must be set for integration tests");
  }
  if (initialized) {
    return;
  }

  const migrationPath = path.resolve(
    __dirname,
    "..",
    "..",
    "src",
    "db",
    "migrations",
    "001_init.sql"
  );
  const sql = await readFile(migrationPath, "utf-8");
  await pool.query(sql);
  initialized = true;
}

export async function clearTestDb(): Promise<void> {
  await pool.query(
    "TRUNCATE TABLE transactions, transfers, accounts RESTART IDENTITY CASCADE"
  );
}

export async function teardownTestDb(): Promise<void> {
  await pool.end();
}

export async function createTestAccount(input: {
  owner_name: string;
  currency: string;
  balance?: string;
}): Promise<{
  id: string;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
}> {
  const result = await pool.query(
    `INSERT INTO accounts (owner_name, currency, balance)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [input.owner_name, input.currency, input.balance ?? "0"]
  );
  return result.rows[0];
}
