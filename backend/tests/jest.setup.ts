import { pool } from "../src/db/client";

// Close the shared pg pool once all tests across every file have completed.
// This avoids hanging Jest on idle database connections.
afterAll(async () => {
  await pool.end().catch(() => {
    // pool may already be ended if another suite closed it first; ignore.
  });
});
