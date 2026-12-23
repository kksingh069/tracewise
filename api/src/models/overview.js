// Reads for the Overview dashboard.
// The heavy grouping happens in the stored functions from migration 003;
// this file just calls them. "Slowest" and "recent" are plain queries (no grouping).
import { sql } from "../db.js";

export const summary = (projectId, from, to) =>
  sql`SELECT * FROM overview_summary(${projectId}, ${from}, ${to})`.then((rows) => rows[0]);

export const timeline = (projectId, from, to, step, tz) =>
  sql`SELECT * FROM overview_timeline(${projectId}, ${from}, ${to}, ${step}, ${tz})`;

export const models = (projectId, from, to) => sql`SELECT * FROM overview_models(${projectId}, ${from}, ${to})`;

export const failures = (projectId, from, to) => sql`SELECT * FROM overview_failures(${projectId}, ${from}, ${to})`;

export const slowest = (projectId, from, to, limit = 5) =>
  sql`
    SELECT id, name, status, final_model, latency_ms, started_at
    FROM traces
    WHERE project_id = ${projectId} AND started_at >= ${from} AND started_at < ${to}
    ORDER BY latency_ms DESC
    LIMIT ${limit}`;

export const endpoints = (projectId, from, to) => sql`SELECT * FROM overview_endpoints(${projectId}, ${from}, ${to})`;

export const recent = (projectId, limit = 6) =>
  sql`
    SELECT id, name, status, final_model, latency_ms, started_at
    FROM traces
    WHERE project_id = ${projectId}
    ORDER BY started_at DESC, id DESC
    LIMIT ${limit}`;
