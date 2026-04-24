import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "../client";

export async function runMigrations(): Promise<void> {
  const alreadyMigrated = await pool.query<{ exists: string | null }>(
    "SELECT to_regclass('public.accounts') as exists"
  );
  if (alreadyMigrated.rows[0]?.exists) {
    console.log("Migrations already applied, skipping.");
    return;
  }

  const migrationPath = path.resolve(__dirname, "001_init.sql");
  const sql = await readFile(migrationPath, "utf-8");
  await pool.query(sql);
  console.log("Migration completed:", migrationPath);
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Migration failed:", error);
      await pool.end();
      process.exit(1);
    });
}
