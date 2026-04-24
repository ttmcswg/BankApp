import request from "supertest";
import { app } from "../src/app";

describe("OpenAPI docs", () => {
  it("GET /docs/schema returns OpenAPI document", async () => {
    const response = await request(app).get("/docs/schema");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      openapi: "3.1.0",
      info: {
        title: "BankApp API",
        version: "1.0.0"
      }
    });
    expect(response.body.paths).toBeDefined();
    expect(response.body.paths["/api/accounts"]).toBeDefined();
    expect(response.body.paths["/api/transfers"]).toBeDefined();

    // The deprecated /api/transactions/:accountId route must NOT be documented.
    expect(response.body.paths["/api/transactions/{accountId}"]).toBeUndefined();

    expect(response.body.components.schemas.Account).toBeDefined();
    expect(response.body.components.schemas.Transaction).toBeDefined();
    expect(response.body.components.schemas.Transfer).toBeDefined();
    expect(response.body.components.schemas.ErrorResponse).toBeDefined();
    expect(response.body.components.schemas.ValidationErrorResponse).toBeDefined();
  });

  it("returns 400 + VALIDATION_ERROR for invalid params", async () => {
    const response = await request(app).get("/api/accounts/not-a-uuid");

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.message).toBe("Request validation failed");
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });
});
