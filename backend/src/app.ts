import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import path from "node:path";
import swaggerUi from "swagger-ui-express";
import { runMigrations } from "./db/migrations/migrate";
import { errorHandler } from "./middleware/errorHandler";
import { accountsRouter } from "./modules/accounts/accounts.router";
import { transfersRouter } from "./modules/transfers/transfers.router";
import { openApiDocument } from "./openapi/document";

dotenv.config();

const app = express();

const corsOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:5173")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

app.use(
  helmet({
    // Swagger UI inlines styles; relax CSP for the docs route rather than globally.
    contentSecurityPolicy: false
  })
);
app.use(
  cors({
    origin: corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}

app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/docs/schema", (_req, res) => {
  res.status(200).json(openApiDocument);
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use("/api/accounts", accountsRouter);
app.use("/api/transfers", transfersRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Endpoint not found"
    }
  });
});

const publicDir = path.resolve(__dirname, "..", "public");
app.use(express.static(publicDir));

app.get(/^\/(?!api).*/, (_req, res) => {
  res.sendFile(path.resolve(publicDir, "index.html"));
});

app.use(errorHandler);

async function bootstrap(): Promise<void> {
  await runMigrations();
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  void bootstrap().catch((error) => {
    console.error("Failed to bootstrap app:", error);
    process.exit(1);
  });
}

export { app };
