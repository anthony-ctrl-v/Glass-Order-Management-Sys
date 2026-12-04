import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { authRouter } from "./auth-routes.js";
import { requireAuthentication } from "./auth.js";
import { customersRouter } from "./customers.js";
import { ConflictError, NotFoundError } from "./errors.js";
import { glassCatalogRouter, glassSpecificationsRouter } from "./glass-specifications.js";
import { ordersRouter } from "./orders.js";
import { productionSetupRouter } from "./production-setup.js";
import { productionScansRouter } from "./production-scans.js";
import { staffRouter } from "./staff.js";

export const app = express();

app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});
app.use("/api/auth", authRouter);
app.use("/api", requireAuthentication);
app.use("/api/staff", staffRouter);
app.use("/api/production-setup", productionSetupRouter);
app.use("/api/production-scans", productionScansRouter);
app.use("/api/customers", customersRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/glass-catalogs", glassCatalogRouter);
app.use("/api/order-items", glassSpecificationsRouter);

const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof ConflictError) {
    response.status(409).json({ error: error.message });
    return;
  }

  if (error instanceof NotFoundError) {
    response.status(404).json({ error: error.message });
    return;
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: "Invalid request.",
      details: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  if (
    typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "P2025"
  ) {
    response.status(404).json({ error: "Record not found." });
    return;
  }

  if (
    typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "P2002"
  ) {
    response.status(409).json({ error: "A record with those values already exists." });
    return;
  }

  console.error("Unhandled API error:", error);
  response.status(500).json({ error: "The request could not be completed." });
};

app.use(errorHandler);
