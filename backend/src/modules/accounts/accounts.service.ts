import { pool } from "../../db/client";
import { NotFoundError } from "../../errors/AppError";
import type { CreateAccountInput } from "./accounts.schema";

export interface Account {
  id: string;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
}

export class AccountsService {
  async createAccount(dto: CreateAccountInput): Promise<Account> {
    const result = await pool.query<Account>(
      `INSERT INTO accounts (owner_name, currency, balance)
       VALUES ($1, $2, 0)
       RETURNING *`,
      [dto.owner_name, dto.currency]
    );
    return result.rows[0];
  }

  async getAccount(id: string): Promise<Account> {
    const result = await pool.query<Account>(
      "SELECT * FROM accounts WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) {
      throw new NotFoundError("Account not found");
    }
    return result.rows[0];
  }

  async listAccounts(filters: { owner_name?: string }): Promise<Account[]> {
    const ownerName = filters.owner_name?.trim();
    if (!ownerName) {
      const result = await pool.query<Account>(
        "SELECT * FROM accounts ORDER BY created_at DESC"
      );
      return result.rows;
    }

    const result = await pool.query<Account>(
      "SELECT * FROM accounts WHERE owner_name ILIKE $1 ORDER BY created_at DESC",
      [`%${ownerName}%`]
    );
    return result.rows;
  }
}

export const accountsService = new AccountsService();
