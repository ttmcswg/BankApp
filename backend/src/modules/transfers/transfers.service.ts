import Big from "big.js";
import { isUniqueViolation, pool, withTransaction } from "../../db/client";
import {
  ConflictError,
  InsufficientFundsError,
  NotFoundError,
  UnprocessableError,
  ValidationError
} from "../../errors/AppError";
import { eventBus } from "../../events/eventBus";
import { computeHash } from "../../utils/computeHash";
import type { CreateTransferInput } from "./transfers.schema";

interface AccountRow {
  id: string;
  currency: string;
  balance: string;
}

export interface TransferRow {
  id: string;
  from_account_id: string;
  to_account_id: string;
  amount: string;
  description: string;
  external_idempotency_key: string | null;
  idempotency_hash: string | null;
  created_at: string;
}

export class TransfersService {
  async createTransfer(
    dto: CreateTransferInput
  ): Promise<{ transfer: TransferRow; replayed: boolean }> {
    if (dto.from_account_id === dto.to_account_id) {
      throw new ValidationError("Cannot transfer to the same account");
    }

    const amount = new Big(dto.amount);
    const payloadHash = dto.idempotency_key
      ? computeHash({
          from_account_id: dto.from_account_id,
          to_account_id: dto.to_account_id,
          amount: amount.toString(),
          description: dto.description
        })
      : null;

    let replayed = false;
    let result: TransferRow;

    try {
      result = await withTransaction(async (client) => {
        if (dto.idempotency_key) {
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            `xfer:${dto.idempotency_key}`
          ]);

          const existing = await client.query<TransferRow>(
            "SELECT * FROM transfers WHERE external_idempotency_key = $1",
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

        // Lock both accounts in deterministic (sorted) order to avoid
        // deadlocks with parallel reverse-direction transfers.
        const [firstId, secondId] = [dto.from_account_id, dto.to_account_id].sort();
        const first = await client.query<AccountRow>(
          "SELECT * FROM accounts WHERE id = $1 FOR UPDATE",
          [firstId]
        );
        const second = await client.query<AccountRow>(
          "SELECT * FROM accounts WHERE id = $1 FOR UPDATE",
          [secondId]
        );

        const rowsById = new Map<string, AccountRow>();
        for (const row of [...first.rows, ...second.rows]) {
          rowsById.set(row.id, row);
        }
        const fromAccount = rowsById.get(dto.from_account_id);
        const toAccount = rowsById.get(dto.to_account_id);
        if (!fromAccount) {
          throw new NotFoundError("Source account not found");
        }
        if (!toAccount) {
          throw new NotFoundError("Destination account not found");
        }

        if (fromAccount.currency !== toAccount.currency) {
          throw new UnprocessableError(
            "CURRENCY_MISMATCH",
            "Cannot transfer between accounts with different currencies"
          );
        }

        if (new Big(fromAccount.balance).lt(amount)) {
          throw new InsufficientFundsError(
            `Account balance of ${new Big(fromAccount.balance).toFixed(2)} ${fromAccount.currency} is insufficient for transfer of ${amount.toFixed(2)}`
          );
        }

        const transferResult = await client.query<TransferRow>(
          `INSERT INTO transfers (from_account_id, to_account_id, amount, description, external_idempotency_key, idempotency_hash)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *`,
          [
            dto.from_account_id,
            dto.to_account_id,
            amount.toString(),
            dto.description,
            dto.idempotency_key ?? null,
            payloadHash
          ]
        );
        const transfer = transferResult.rows[0];

        await client.query(
          `INSERT INTO transactions (account_id, type, amount, description, transfer_id)
           VALUES ($1, 'DEBIT', $2, $3, $4)`,
          [dto.from_account_id, amount.toString(), dto.description, transfer.id]
        );
        await client.query(
          `INSERT INTO transactions (account_id, type, amount, description, transfer_id)
           VALUES ($1, 'CREDIT', $2, $3, $4)`,
          [dto.to_account_id, amount.toString(), dto.description, transfer.id]
        );

        await client.query(
          "UPDATE accounts SET balance = balance - $1 WHERE id = $2",
          [amount.toString(), dto.from_account_id]
        );
        await client.query(
          "UPDATE accounts SET balance = balance + $1 WHERE id = $2",
          [amount.toString(), dto.to_account_id]
        );

        return transfer;
      });
    } catch (error) {
      if (isUniqueViolation(error) && dto.idempotency_key) {
        const existing = await pool.query<TransferRow>(
          "SELECT * FROM transfers WHERE external_idempotency_key = $1",
          [dto.idempotency_key]
        );
        if (existing.rows.length > 0) {
          if (existing.rows[0].idempotency_hash !== payloadHash) {
            throw new ConflictError("Idempotency key reused with different payload");
          }
          eventBus.publish({
            type: "TRANSFER_CREATED",
            payload: existing.rows[0],
            timestamp: new Date()
          });
          return { transfer: existing.rows[0], replayed: true };
        }
      }
      throw error;
    }

    eventBus.publish({
      type: "TRANSFER_CREATED",
      payload: result,
      timestamp: new Date()
    });
    return { transfer: result, replayed };
  }
}

export const transfersService = new TransfersService();
