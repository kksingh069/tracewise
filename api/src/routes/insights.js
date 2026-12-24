// Phase 7: users & sessions, filter choices, CSV export.
//
//   GET /v1/projects/:ref/users?range=30d&q=          → one row per user of your app
//   GET /v1/projects/:ref/users/:userRef?range=30d    → one user: totals, sessions, latest calls
//   GET /v1/projects/:ref/trace-facets                → choices for the filter menus
//   GET /v1/projects/:ref/exports/traces.csv?…filters → download traces as a spreadsheet
import { Router } from "express";
import { HttpError, route, validate } from "../lib/http.js";
import { traceFilters, userRefParam, usersQuery } from "../lib/schemas.js";
import { requireUser } from "../middleware/auth.js";
import { costUsd } from "../lib/pricing.js";
import * as traces from "../models/traces.js";
import * as users from "../models/appUsers.js";
import * as audit from "../models/audit.js";
import { myProject } from "./projects.js";

export const insightsRouter = Router();
insightsRouter.use(requireUser);

const DAYS = { "24h": 1, "7d": 7, "30d": 30, "90d": 90 };
const period = (range, now = new Date()) => ({ from: new Date(now.getTime() - DAYS[range] * 86_400_000), to: now });

// A user's cost = each model's tokens × that model's price, added up.
const costOf = (models) => {
  let total = 0;
  let priced = false;
  for (const m of models) {
    const c = costUsd(m.model, m.tokensIn, m.tokensOut);
    if (c != null) {
      total += c;
      priced = true;
    }
  }
  return priced ? total : null;
};

const shapeUser = (u) => ({
  userRef: u.user_ref,
  calls: u.calls,
  errors: u.errors,
  fallbacks: u.fallbacks,
  errorRate: u.calls ? u.errors / u.calls : 0,
  p95Ms: u.p95_ms,
  tokensIn: Number(u.tokens_in),
  tokensOut: Number(u.tokens_out),
  costUsd: costOf(u.models),
  firstSeen: u.first_seen,
  lastSeen: u.last_seen,
});

insightsRouter.get(
  "/projects/:ref/users",
  route(async (req, res) => {
    const project = await myProject(req);
    const { range, q } = validate(usersQuery, req.query);
    const { from, to } = period(range);
    const [rows, totals] = await Promise.all([users.list(project.id, from, to, q), users.totals(project.id, from, to)]);
    res.json({ range, users: rows.map(shapeUser), totals });
  }),
);

insightsRouter.get(
  "/projects/:ref/users/:userRef",
  route(async (req, res) => {
    const project = await myProject(req);
    const userRef = validate(userRefParam, req.params.userRef);
    const { range } = validate(usersQuery, req.query);
    const { from, to } = period(range);
    const [row] = await users.list(project.id, from, to, null, userRef);
    if (!row) throw new HttpError(404, "user_not_found", "No calls from this user in this period.");
    const [sessions, latest] = await Promise.all([
      users.sessions(project.id, userRef, from, to),
      traces.listPage(project.id, { user: userRef, from: from.toISOString() }, { limit: 20 }),
    ]);
    res.json({
      range,
      user: shapeUser(row),
      sessions: sessions.map((s) => ({
        no: s.session_no,
        startedAt: s.started_at,
        endedAt: s.ended_at,
        calls: s.calls,
        errors: s.errors,
        fallbacks: s.fallbacks,
        tokens: Number(s.tokens_in) + Number(s.tokens_out),
        names: s.names,
      })),
      latest: latest.traces,
    });
  }),
);

insightsRouter.get(
  "/projects/:ref/trace-facets",
  route(async (req, res) => {
    const project = await myProject(req);
    res.json(await traces.facets(project.id));
  }),
);

// ---- CSV export ----

const MAX_ROWS = 10_000;
const COLUMNS = [
  ["trace_id", (t) => t.id],
  ["started_at", (t) => new Date(t.started_at).toISOString()],
  ["name", (t) => t.name],
  ["status", (t) => t.status],
  ["model", (t) => t.final_model],
  ["models_tried", (t) => t.attempt_count],
  ["latency_ms", (t) => t.latency_ms],
  ["tokens_in", (t) => t.tokens_in],
  ["tokens_out", (t) => t.tokens_out],
  ["cost_usd_estimate", (t) => {
    const c = costUsd(t.final_model, t.tokens_in || 0, t.tokens_out || 0);
    return c == null ? "" : c.toFixed(6);
  }],
  ["user", (t) => t.user_ref],
  ["prompt_version", (t) => t.prompt_version],
  ["error", (t) => t.error_message],
  ["tags", (t) => (t.tags && Object.keys(t.tags).length ? JSON.stringify(t.tags) : "")],
];

// One spreadsheet cell.
// • Quotes around values with commas, quotes or line breaks (the CSV rules).
// • A value starting with = + - @ would run as a formula in Excel ("CSV injection"),
//   so it gets a ' in front, which Excel shows as plain text.
export function csvCell(value) {
  if (value == null) return "";
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

insightsRouter.get(
  "/projects/:ref/exports/traces.csv",
  route(async (req, res) => {
    const project = await myProject(req);
    const filters = validate(traceFilters, req.query);
    const day = new Date().toISOString().slice(0, 10);
    res.set({
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${project.slug}-traces-${day}.csv"`,
      "cache-control": "no-store",
    });
    // \uFEFF tells Excel the file is UTF-8, so names with ₹ or Hindi text show correctly.
    res.write(`\uFEFF${COLUMNS.map(([h]) => h).join(",")}\r\n`);

    // Reads 500 at a time with the same cursor as the Traces page, and writes as it goes,
    // so even 10,000 rows never sit in memory all at once.
    let before = null;
    let written = 0;
    while (written < MAX_ROWS) {
      const page = await traces.listPage(project.id, filters, { before, limit: Math.min(100, MAX_ROWS - written) });
      for (const t of page.traces) res.write(`${COLUMNS.map(([, get]) => csvCell(get(t))).join(",")}\r\n`);
      written += page.traces.length;
      if (!page.nextCursor) break;
      const [at, id] = page.nextCursor.split("|");
      before = { at, id };
    }
    await audit.record(project.id, req.user.id, "export.csv", { rows: written });
    res.end();
  }),
);
