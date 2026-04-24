import request from "supertest";
import { app } from "../src/app";
import { eventBus, type LedgerEvent } from "../src/events/eventBus";
import { clearTestDb, createTestAccount, setupTestDb } from "./helpers/testDb";

describe("Event bus", () => {
  beforeAll(async () => {
    await setupTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  it("publishes TRANSACTION_CREATED after a transaction commit", async () => {
    const account = await createTestAccount({ owner_name: "Evented", currency: "USD" });

    const events: LedgerEvent[] = [];
    const unsubscribe = eventBus.subscribe("TRANSACTION_CREATED", (event) => {
      events.push(event);
    });

    try {
      const response = await request(app)
        .post(`/api/accounts/${account.id}/transactions`)
        .send({ type: "CREDIT", amount: 10, description: "event test" });
      expect(response.status).toBe(201);
    } finally {
      unsubscribe();
    }

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("TRANSACTION_CREATED");
    expect(events[0].payload).toMatchObject({
      account_id: account.id,
      type: "CREDIT",
      amount: "10.0000"
    });
  });

  it("publishes TRANSFER_CREATED after a transfer commit", async () => {
    const from = await createTestAccount({
      owner_name: "From",
      currency: "USD",
      balance: "100"
    });
    const to = await createTestAccount({ owner_name: "To", currency: "USD" });

    const events: LedgerEvent[] = [];
    const unsubscribe = eventBus.subscribe("TRANSFER_CREATED", (event) => {
      events.push(event);
    });

    try {
      const response = await request(app).post("/api/transfers").send({
        from_account_id: from.id,
        to_account_id: to.id,
        amount: 25,
        description: "event transfer"
      });
      expect(response.status).toBe(201);
    } finally {
      unsubscribe();
    }

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("TRANSFER_CREATED");
    expect(events[0].payload).toMatchObject({
      from_account_id: from.id,
      to_account_id: to.id,
      amount: "25.0000"
    });
  });

  it("does not publish when a transaction fails (e.g. insufficient funds)", async () => {
    const account = await createTestAccount({
      owner_name: "NoEvent",
      currency: "USD",
      balance: "5"
    });

    const events: LedgerEvent[] = [];
    const unsubscribe = eventBus.subscribe("TRANSACTION_CREATED", (event) => {
      events.push(event);
    });

    try {
      const response = await request(app)
        .post(`/api/accounts/${account.id}/transactions`)
        .send({ type: "DEBIT", amount: 999, description: "boom" });
      expect(response.status).toBe(422);
    } finally {
      unsubscribe();
    }

    expect(events).toHaveLength(0);
  });

  it("isolates subscriber exceptions from the publisher", () => {
    const unsubscribe = eventBus.subscribe("TRANSACTION_CREATED", () => {
      throw new Error("boom");
    });

    try {
      expect(() =>
        eventBus.publish({
          type: "TRANSACTION_CREATED",
          payload: { smoke: true },
          timestamp: new Date()
        })
      ).not.toThrow();
    } finally {
      unsubscribe();
    }
  });
});
