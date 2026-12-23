// Phase 4 tests: the Overview dashboard and its stored functions.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;

const { setClientForTests } = await import("../src/db.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const projects = await import("../src/models/projects.js");
const traces = await import("../src/models/traces.js");
const { buildOverview } = await import("../src/services/overview.js");
const { costUsd } = await import("../src/lib/pricing.js");

let pg, server, base, cookie, projectId, emptyId, otherId;
const NOW = new Date("2026-12-23T12:00:00Z");
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3600_000).toISOString();

function t(hours, status, latencyMs, extra = {}) {
  const failed = { provider: "gemini", model: "gemini-3.8-flash", ok: false, httpStatus: 429, errorCode: "rate_limit", latencyMs: 300 };
  const answered = { provider: "gemini", model: "gemini-3.7-flash", ok: true, httpStatus: 200, latencyMs: latencyMs - 300 };
  return {
    id: randomUUID(),
    name: "roadmap_draft",
    status,
    startedAt: hoursAgo(hours),
    latencyMs,
    finalModel: status === "error" ? null : status === "fallback" ? "gemini-3.7-flash" : "gemini-3.8-flash",
    tokensIn: status === "error" ? null : 1000,
    tokensOut: status === "error" ? null : 500,
    tags: {},
    attempts: status === "fallback" ? [failed, answered] : status === "error" ? [failed] : [],
    ...extra,
  };
}

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  const me = await users.upsertFromGithub({ githubId: 1, login: "krishna", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(me.id, 30)}`;
  projectId = (await projects.create(me.id, "Career OS")).id;
  emptyId = (await projects.create(me.id, "Empty")).id;
  const other = await users.upsertFromGithub({ githubId: 2, login: "other", name: null, avatarUrl: null, email: null });
  otherId = (await projects.create(other.id, "Theirs")).id;

  // Last 7 days: 6 success, 3 fallback, 1 error. The 7 days before: 4 success.
  await traces.insertBatch(projectId, [
    ...[1, 2, 5, 30, 50, 100].map((h, i) => t(h, "success", 1000 + i * 100)),
    t(3, "fallback", 3000),
    t(26, "fallback", 4000),
    t(90, "fallback", 5000),
    t(4, "error", 8000),
    ...[200, 210, 220, 230].map((h) => t(h, "success", 900)),
  ]);

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const get = (path) => fetch(base + path, { headers: { cookie } });

test("summary counts calls, failures, latency and tokens", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  assert.equal(o.summary.calls, 10);
  assert.equal(o.summary.successes, 6);
  assert.equal(o.summary.fallbacks, 3);
  assert.equal(o.summary.errors, 1);
  assert.equal(o.summary.errorRate, 0.1);
  assert.equal(o.summary.tokensIn, 9000, "9 answered calls × 1,000");
  assert.ok(o.summary.p95Ms > 5000 && o.summary.p95Ms <= 8000, `p95 is near the slowest call: ${o.summary.p95Ms}`);
});

test("compares with the previous period", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  assert.equal(o.summary.change.calls, 1.5, "10 now vs 4 before = +150%");
  assert.equal(o.summary.change.errorRate, 0.1, "error rate went from 0% to 10%");
});

test("timeline has a row for every day, including quiet ones, and adds up", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  assert.equal(o.timeline.length, 8, "7 days that start mid-day touch 8 calendar days");
  assert.equal(o.timeline.reduce((s, d) => s + d.calls, 0), 10);
  assert.ok(o.timeline.some((d) => d.calls === 0), "quiet days show as 0");

  const day = await buildOverview(projectId, { range: "24h", tz: "UTC" }, NOW);
  assert.equal(day.step, "hour");
  assert.equal(day.timeline.length, 24, "noon to noon = 24 hours");
  assert.equal(day.timeline.reduce((s, h) => s + h.calls, 0), 5, "calls 1–5 hours ago");
});

test("days follow the viewer's time zone", async () => {
  const utc = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  const ist = await buildOverview(projectId, { range: "7d", tz: "Asia/Kolkata" }, NOW);
  assert.equal(new Date(utc.timeline.at(-1).at).toISOString(), "2026-12-23T00:00:00.000Z");
  assert.equal(new Date(ist.timeline.at(-1).at).toISOString(), "2026-12-22T18:30:00.000Z", "midnight in India");
});

test("models and their estimated cost", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  const [top, second] = o.models;
  assert.deepEqual([top.model, top.calls, second.model, second.calls], ["gemini-3.8-flash", 6, "gemini-3.7-flash", 3]);
  assert.equal(top.costUsd, costUsd("gemini-3.8-flash", 6000, 3000));
  assert.ok(o.summary.costUsd > 0);
  assert.equal(costUsd("some-unknown-model", 1000, 1000), null, "unknown price → null, not $0");
});

test("failures are grouped by model and reason", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  assert.deepEqual(o.failures, [{ model: "gemini-3.8-flash", errorCode: "rate_limit", failures: 4, wastedMs: 1200 }]);
  assert.equal(o.slowest[0].latency_ms, 8000, "slowest call first");
});

test("endpoints and recent calls", async () => {
  const o = await buildOverview(projectId, { range: "7d", tz: "UTC" }, NOW);
  assert.deepEqual(o.endpoints.map((e) => [e.name, e.calls, e.errors, e.fallbacks]), [["roadmap_draft", 10, 1, 3]]);
  assert.equal(o.endpoints[0].change, 1.5);
  assert.equal(o.recent.length, 6);
  assert.ok(new Date(o.recent[0].started_at) >= new Date(o.recent[1].started_at), "newest first");
});

test("an empty project returns zeros, not errors", async () => {
  const o = await buildOverview(emptyId, { range: "30d", tz: "UTC" }, NOW);
  assert.equal(o.summary.calls, 0);
  assert.equal(o.summary.errorRate, 0);
  assert.equal(o.summary.change.calls, null);
  assert.equal(o.timeline.length, 31);
  assert.deepEqual(o.models, []);
});

test("GET /overview: validation and ownership", async () => {
  const ok = await get(`/v1/projects/${projectId}/overview?range=24h&tz=Asia/Kolkata`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).range, "24h");
  assert.equal((await get(`/v1/projects/${projectId}/overview?range=1y`)).status, 400);
  assert.equal((await get(`/v1/projects/${projectId}/overview?tz=Mars/Base`)).status, 400);
  assert.equal((await get(`/v1/projects/${otherId}/overview`)).status, 404, "someone else's project");
  assert.equal((await fetch(`${base}/v1/projects/${projectId}/overview`)).status, 401, "not signed in");
});
