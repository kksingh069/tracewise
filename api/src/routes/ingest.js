// Where apps send their traces (Phase 2).
//
//   POST /v1/ingest/traces
//   Authorization: Bearer tw_live_...
//   { "traces": [ { id, name, status, startedAt, latencyMs, attempts: [...] }, ... ] }
//
// Uses the project's API key, not the sign-in cookie, because it is called
// from servers (like Career OS), not from a browser.
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { batchSchema } from "../lib/traceSchema.js";
import * as apiKeys from "../models/apiKeys.js";
import * as traces from "../models/traces.js";

export const ingestRouter = Router();

async function projectFromKey(req) {
  const header = req.headers.authorization || "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const projectId = await apiKeys.findProjectByKey(key);
  if (!projectId) throw new HttpError(401, "bad_api_key", "Missing, unknown or revoked API key.");
  return projectId;
}

ingestRouter.post(
  "/traces",
  route(async (req, res) => {
    const projectId = await projectFromKey(req);
    const { traces: batch } = validate(batchSchema, req.body);

    const used = await traces.countThisMonth(projectId);
    if (used + batch.length > config.limits.tracesPerMonth) {
      throw new HttpError(429, "monthly_limit", `This project has used its ${config.limits.tracesPerMonth} traces for this month.`);
    }

    const result = await traces.insertBatch(projectId, batch);
    // 202 Accepted: "got it". The SDK doesn't wait on this for anything else.
    res.status(202).json(result);
  }),
);
