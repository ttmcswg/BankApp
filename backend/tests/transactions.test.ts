import request from "supertest";
import { pool } from "../src/db/client";
import { app } from "../src/app";
import {
  clearTestDb,
  createTestAccount,
  setupTestDb
} from "./helpers/testDb";

describe("Transactions API", () => {
  beforeAll(async () => {
    await setupTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  it("CREDIT increases balance", async () => {
    const account = await createTestAccount({
      owner_name: "Credit",
      currency: "USD",
      balance: "0"
    });

    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "CREDIT", amount: 100, description: "deposit" });

    expect(response.status).toBe(201);
    const updated = await request(app).get(`/api/accounts/${account.id}`);
    expect(updated.body.balance).toBe("100.0000");
  });

  it("DEBIT decreases balance", async () => {
    const account = await createTestAccount({
      owner_name: "Debit",
      currency: "USD",
      balance: "100"
    });

    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "DEBIT", amount: 40, description: "payment" });

    expect(response.status).toBe(201);
    const updated = await request(app).get(`/api/accounts/${account.id}`);
    expect(updated.body.balance).toBe("60.0000");
  });

  it("DEBIT insufficient funds returns 422 with correct code", async () => {
    const account = await createTestAccount({
      owner_name: "Low Balance",
      currency: "USD",
      balance: "10"
    });

    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "DEBIT", amount: 50, description: "too much" });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("INSUFFICIENT_FUNDS");
  });

  it("amount zero returns 400", async () => {
    const account = await createTestAccount({
      owner_name: "Zero",
      currency: "USD",
      balance: "10"
    });
    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "CREDIT", amount: 0, description: "bad" });
    expect(response.status).toBe(400);
  });

  it("negative amount returns 400", async () => {
    const account = await createTestAccount({
      owner_name: "Negative",
      currency: "USD",
      balance: "10"
    });
    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "CREDIT", amount: -1, description: "bad" });
    expect(response.status).toBe(400);
  });

  it("missing description returns 400", async () => {
    const account = await createTestAccount({
      owner_name: "No Description",
      currency: "USD",
      balance: "10"
    });
    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({ type: "CREDIT", amount: 5 });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("invalid account UUID in transaction path returns 400", async () => {
    const response = await request(app)
      .post("/api/accounts/not-a-uuid/transactions")
      .send({ type: "CREDIT", amount: 10, description: "invalid path" });
    expect([400, 422]).toContain(response.status);
  });

  it("idempotency same key same payload returns same result and no duplicate", async () => {
    const account = await createTestAccount({
      owner_name: "Idempotent",
      currency: "USD"
    });

    const payload = {
      type: "CREDIT",
      amount: 20,
      description: "idempotent credit",
      idempotency_key: "same-key"
    };

    const first = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send(payload);
    const second = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(first.body.external_idempotency_key).toBe("same-key");

    const count = await pool.query(
      "SELECT COUNT(*)::int as count FROM transactions WHERE account_id = $1",
      [account.id]
    );
    expect(count.rows[0].count).toBe(1);
  });

  it("idempotency same key with different payload returns 409", async () => {
    const account = await createTestAccount({
      owner_name: "Conflict",
      currency: "USD"
    });

    await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({
        type: "CREDIT",
        amount: 20,
        description: "first",
        idempotency_key: "shared-key"
      });

    const response = await request(app)
      .post(`/api/accounts/${account.id}/transactions`)
      .send({
        type: "CREDIT",
        amount: 25,
        description: "second",
        idempotency_key: "shared-key"
      });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
  });

  it("transaction record is immutable (no UPDATE endpoint)", async () => {
    const response = await request(app).put("/api/accounts/anything/transactions");
    expect(response.status).toBe(404);
  });

  it("concurrent duplicate idempotent requests produce exactly one row", async () => {
    const account = await createTestAccount({
      owner_name: "Concurrent",
      currency: "USD",
      balance: "0"
    });

    const payload = {
      type: "CREDIT",
      amount: 42,
      description: "race",
      idempotency_key: "concurrent-key"
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post(`/api/accounts/${account.id}/transactions`).send(payload)
      )
    );

    // Exactly one 201 (the winner), rest are 200 replays; none should be 500.
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(4);
    const ids = new Set(responses.map((r) => r.body.id));
    expect(ids.size).toBe(1);

    const count = await pool.query(
      "SELECT COUNT(*)::int as count FROM transactions WHERE account_id = $1",
      [account.id]
    );
    expect(count.rows[0].count).toBe(1);

    const balance = await request(app).get(`/api/accounts/${account.id}`);
    expect(balance.body.balance).toBe("42.0000");
  });
});
