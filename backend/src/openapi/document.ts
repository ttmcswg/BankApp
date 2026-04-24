import { OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { registry } from "./registry";

const generator = new OpenApiGeneratorV31(registry.definitions);

export const openApiDocument = generator.generateDocument({
  openapi: "3.1.0",
  info: {
    title: "BankApp API",
    version: "1.0.0",
    description:
      "Express API contracts generated directly from Zod schemas for validation and documentation parity."
  },
  servers: [
    { url: "http://localhost:3000", description: "Local backend" },
    { url: "/", description: "Same host relative URL" }
  ]
});
