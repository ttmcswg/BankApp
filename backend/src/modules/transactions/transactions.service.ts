import Big from "big.js";
import { withTransaction, pool, isUniqueViolation } from "../../db/client";
import {
  ConflictError,
  InsufficientFundsError,
  NotFoundError
} from "../../errors/AppError";
import { eventBus } from "../../events/eventBus";
import { computeHash } from "../../utils/computeHash";
import type { CreateTransactionInput } from "./transactions.schema";

export interface TransactionRow {
  id: string;
  account_id: string;
  type: "CREDIT" | "DEBIT";
  amount: string;
  description: string;
  external_idempotency_key: string | null;
  idempotency_hash: string | null;
  transfer_id: string | null;
  created_at: string;
}

interface AccountRow {
  id: string;
  currency: string;
  balance: string;
}

export class TransactionsService {
  async createTransaction(
    accountId: string,
    dto: CreateTransactionInput
  ): Promise<{ transaction: TransactionRow; replayed: boolean }> {
    const amount = new Big(dto.amount);
    const payloadHash = dto.idempotency_key
      ? computeHash({
          accountId,
          type: dto.type,
          amount: amount.toString(),
          description: dto.description
        })
      : null;

    let replayed = false;
    let result: TransactionRow;

    try {
      result = await withTransaction(async (client) => {
        if (dto.idempotency_key) {
          // Serialize any concurrent calls sharing this idempotency key so
          // the existence check and insert happen atomically across workers.
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            `txn:${dto.idempotency_key}`
          ]);

          const existing = await client.query<TransactionRow>(
            "SELECT * FROM transactions WHERE external_idempotency_key = $1",
            [dto.idempotency_key]
          );
          if (existing.rows.length > 0) {
            if (existing.rows[0].idempotency_hash !== payloadHash) {
              throw new ConflictError("Idempotency key reused with different payload");
            }
            replayed = true;
            return existing.rows[0];
          }
        }

        const accountResult = await client.query<AccountRow>(
          "SELECT * FROM accounts WHERE id = $1 FOR UPDATE",
          [accountId]
        );
        if (accountResult.rows.length === 0) {
          throw new NotFoundError("Account not found");
        }
        const account = accountResult.rows[0];

        if (dto.type === "DEBIT") {
          const balance = new Big(account.balance);
          if (balance.lt(amount)) {
            throw new InsufficientFundsError(
              `Account balance of ${balance.toFixed(2)} ${account.currency} is insufficient for debit of ${amount.toFixed(2)}`
            );
          }
        }

        const txResult = await client.query<TransactionRow>(
          `INSERT INTO transactions (account_id, type, amount, description, external_idempotency_key, idempotency_hash)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *`,
          [
            accountId,
            dto.type,
            amount.toString(),
            dto.description,
            dto.idempotency_key ?? null,
            payloadHash
          ]
        );

        const operator = dto.type === "CREDIT" ? "+" : "-";
        await client.query(
          `UPDATE accounts SET balance = balance ${operator} $1 WHERE id = $2`,
          [amount.toString(), accountId]
        );

        return txResult.rows[0];
      });
    } catch (error) {
      // Safety net: if advisory-lock is bypassed and a concurrent request
      // committed first, Postgres raises a unique-violation. Re-read the
      // row and resolve it as a replay (or 409 on payload mismatch).
      if (isUniqueViolation(error) && dto.idempotency_key) {
        const existing = await pool.query<TransactionRow>(
          "SELECT * FROM transactions WHERE external_idempotency_key = $1",
          [dto.idempotency_key]
        );
        if (existing.rows.length > 0) {
          if (existing.rows[0].idempotency_hash !== payloadHash) {
            throw new ConflictError("Idempotency key reused with different payload");
          }
          eventBus.publish({
            type: "TRANSACTION_CREATED",
            payload: existing.rows[0],
            timestamp: new Date()
          });
          return { transaction: existing.rows[0], replayed: true };
        }
      }
      throw error;
    }

    eventBus.publish({
      type: "TRANSACTION_CREATED",
      payload: result,
      timestamp: new Date()
    });
    return { transaction: result, replayed };
  }

  async listTransactionsForAccount(accountId: string): Promise<TransactionRow[]> {
    const account = await pool.query("SELECT id FROM accounts WHERE id = $1", [accountId]);
    if (account.rows.length === 0) {
      throw new NotFoundError("Account not found");
    }

    const result = await pool.query<TransactionRow>(
      `SELECT * FROM transactions
       WHERE account_id = $1
       ORDER BY created_at DESC`,
      [accountId]
    );
    return result.rows;
  }
}

export const transactionsService = new TransactionsService();
