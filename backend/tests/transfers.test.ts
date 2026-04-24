import request from "supertest";
import { pool } from "../src/db/client";
import { app } from "../src/app";
import {
  clearTestDb,
  createTestAccount,
  setupTestDb
} from "./helpers/testDb";

describe("Transfers API", () => {
  beforeAll(async () => {
    await setupTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  it("happy path updates both balances", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "100"
    });
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "10"
    });

    const response = await request(app).post("/api/transfers").send({
      from_account_id: from.id,
      to_account_id: to.id,
      amount: 30,
      description: "transfer"
    });

    expect(response.status).toBe(201);

    const fromAccount = await request(app).get(`/api/accounts/${from.id}`);
    const toAccount = await request(app).get(`/api/accounts/${to.id}`);
    expect(fromAccount.body.balance).toBe("70.0000");
    expect(toAccount.body.balance).toBe("40.0000");
  });

  it("insufficient funds returns 422 and no balances change", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "5"
    });
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "10"
    });

    const response = await request(app).post("/api/transfers").send({
      from_account_id: from.id,
      to_account_id: to.id,
      amount: 30,
      description: "too high"
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("INSUFFICIENT_FUNDS");

    const fromAccount = await request(app).get(`/api/accounts/${from.id}`);
    const toAccount = await request(app).get(`/api/accounts/${to.id}`);
    expect(fromAccount.body.balance).toBe("5.0000");
    expect(toAccount.body.balance).toBe("10.0000");
  });

  it("different currencies returns 422 and no balances change", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "50"
    });
    const to = await createTestAccount({
      owner_name: "To",
      currency: "EUR",
      balance: "10"
    });

    const response = await request(app).post("/api/transfers").send({
      from_account_id: from.id,
      to_account_id: to.id,
      amount: 10,
      description: "bad currency"
    });
    expect(response.status).toBe(422);

    const fromAccount = await request(app).get(`/api/accounts/${from.id}`);
    const toAccount = await request(app).get(`/api/accounts/${to.id}`);
    expect(fromAccount.body.balance).toBe("50.0000");
    expect(toAccount.body.balance).toBe("10.0000");
  });

  it("same account returns 400", async () => {
    const account = await createTestAccount({
      owner_name: "Same",
      currency: "USD",
      balance: "100"
    });

    const response = await request(app).post("/api/transfers").send({
      from_account_id: account.id,
      to_account_id: account.id,
      amount: 10,
      description: "same"
    });
    expect(response.status).toBe(400);
  });

  it("missing from_account_id returns 400", async () => {
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "100"
    });
    const response = await request(app).post("/api/transfers").send({
      to_account_id: to.id,
      amount: 10,
      description: "missing from account"
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("unknown from_account returns 404", async () => {
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "100"
    });
    const response = await request(app).post("/api/transfers").send({
      from_account_id: "00000000-0000-0000-0000-000000000001",
      to_account_id: to.id,
      amount: 10,
      description: "unknown from"
    });
    expect(response.status).toBe(404);
  });

  it("unknown to_account returns 404", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "100"
    });
    const response = await request(app).post("/api/transfers").send({
      from_account_id: from.id,
      to_account_id: "00000000-0000-0000-0000-000000000001",
      amount: 10,
      description: "unknown to"
    });
    expect(response.status).toBe(404);
  });

  it("idempotency same key and payload returns same transfer and no duplicate", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "100"
    });
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "0"
    });

    const payload = {
      from_account_id: from.id,
      to_account_id: to.id,
      amount: 20,
      description: "idempotent transfer",
      idempotency_key: "transfer-key"
    };

    const first = await request(app).post("/api/transfers").send(payload);
    const second = await request(app).post("/api/transfers").send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    const count = await pool.query("SELECT COUNT(*)::int as count FROM transfers");
    expect(count.rows[0].count).toBe(1);
  });

  it("atomicity creates linked DEBIT and CREDIT transactions", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "100"
    });
    const to = await createTestAccount({
      owner_name: "To",
      currency: "USD",
      balance: "0"
    });

    const response = await request(app).post("/api/transfers").send({
      from_account_id: from.id,
      to_account_id: to.id,
      amount: 30,
      description: "atomic link"
    });

    expect(response.status).toBe(201);
    const transferId = response.body.id;

    const txRows = await pool.query(
      `SELECT account_id, type, transfer_id
       FROM transactions
       WHERE transfer_id = $1
       ORDER BY type`,
      [transferId]
    );
    expect(txRows.rows).toHaveLength(2);
    expect(txRows.rows[0].transfer_id).toBe(transferId);
    expect(txRows.rows[1].transfer_id).toBe(transferId);
    expect(txRows.rows.map((row) => row.type).sort()).toEqual(["CREDIT", "DEBIT"]);
  });
});
