// GET /health → is the API up, and can it reach the database?
import { Router } from "express";
import { sql, hasDatabase } from "../db.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const result = { ok: true, service: "tracewise-api", time: new Date().toISOString(), database: "not_configured" };

  if (hasDatabase()) {
    try {
      const started = Date.now();
      await sql`SELECT 1`;
      result.database = "connected";
      result.dbLatencyMs = Date.now() - started;
    } catch {
      // Never send the real error to the client: it can contain connection details.
      result.ok = false;
      result.database = "unreachable";
    }
  }

  res.status(result.ok ? 200 : 503).json(result);
});
