import request from "supertest";
import { app } from "../src/app";
import {
  clearTestDb,
  createTestAccount,
  setupTestDb
} from "./helpers/testDb";

describe("Accounts API", () => {
  beforeAll(async () => {
    await setupTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  it("POST /accounts returns 201 with account shape", async () => {
    const response = await request(app).post("/api/accounts").send({
      owner_name: "Alice",
      currency: "USD"
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      owner_name: "Alice",
      currency: "USD",
      balance: "0.0000"
    });
    expect(response.body.id).toBeDefined();
  });

  it("POST /accounts returns 400 for missing owner_name", async () => {
    const response = await request(app).post("/api/accounts").send({
      currency: "USD"
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it.each(["US", "usd", ""])(
    "POST /accounts returns 400 for invalid currency %s",
    async (currency) => {
      const response = await request(app).post("/api/accounts").send({
        owner_name: "Alice",
        currency
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  );

  it("GET /accounts/:id returns 200", async () => {
    const account = await createTestAccount({
      owner_name: "Bob",
      currency: "USD"
    });

    const response = await request(app).get(`/api/accounts/${account.id}`);
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(account.id);
  });

  it("GET /accounts/:id returns 404 for unknown id", async () => {
    const response = await request(app).get(
      "/api/accounts/00000000-0000-0000-0000-000000000001"
    );
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("GET /accounts?owner_name=X filters correctly (case-insensitive)", async () => {
    await createTestAccount({ owner_name: "Alice Johnson", currency: "USD" });
    await createTestAccount({ owner_name: "Bob", currency: "USD" });
    await createTestAccount({ owner_name: "MALICE Corp", currency: "USD" });

    const response = await request(app).get("/api/accounts?owner_name=alice");
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
    expect(response.body.map((a: { owner_name: string }) => a.owner_name)).toEqual(
      expect.arrayContaining(["Alice Johnson", "MALICE Corp"])
    );
  });
});
