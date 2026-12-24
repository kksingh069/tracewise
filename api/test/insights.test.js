// Phase 7 tests: users, sessions, filters and CSV export.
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
const traces = await import("../src/models/traces.js");
const { csvCell } = await import("../src/routes/insights.js");

let pg, server, base, cookie;
const minsAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

function t(minutesAgo, extra = {}) {
  return {
    id: randomUUID(),
    name: "roadmap_draft",
    status: "success",
    startedAt: minsAgo(minutesAgo),
    latencyMs: 1000,
    finalModel: "gemini-3.8-flash",
    promptVersion: "planner v1",
    tokensIn: 1000,
    tokensOut: 500,
    tags: {},
    attempts: [],
    ...extra,
  };
}

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));
  const me = await users.upsertFromGithub({ githubId: 1, login: "owner", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(me.id, 30)}`;
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  await call("/v1/projects", "POST", { name: "Career OS" });
  const [{ id }] = (await pg.sql`SELECT id FROM projects`).rows;

  await traces.insertBatch(id, [
    // usr_1: two sessions — three calls 5 min apart, then a 2-hour gap, then two more.
    t(300, { userRef: "usr_1" }),
    t(295, { userRef: "usr_1", status: "error", finalModel: null, tokensIn: null, tokensOut: null, error: "=HYPERLINK(\"x\")" }),
    t(290, { userRef: "usr_1", name: "task_split", promptVersion: "planner v2" }),
    t(170, { userRef: "usr_1", status: "fallback", finalModel: "gemini-3.7-flash", latencyMs: 5000, tags: { plan: "pro" } }),
    t(165, { userRef: "usr_1", latencyMs: 4000, tags: { plan: "pro" } }),
    // usr_2: one call.
    t(60, { userRef: "usr_2", name: "code_audit", finalModel: "llama-3.3-70b", tags: { plan: "free" } }),
    // no user.
    t(30, { name: "weekly_review, monthly" }),
  ]);
});
after(() => server.close());

async function call(path, method = "GET", body) {
  const res = await fetch(base + path, {
    method,
    headers: { cookie, origin: "http://localhost:3000", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get("content-type") || "";
  return { status: res.status, headers: res.headers, body: type.includes("json") ? await res.json() : await res.text() };
}

test("users: one row each, busiest first, with cost and error rate", async () => {
  const { body } = await call("/v1/projects/career-os/users?range=7d");
  assert.deepEqual(body.users.map((u) => [u.userRef, u.calls, u.errors, u.fallbacks]), [["usr_1", 5, 1, 1], ["usr_2", 1, 0, 0]]);
  assert.equal(body.users[0].errorRate, 0.2);
  assert.ok(body.users[0].costUsd > 0, "priced from each model's tokens");
  assert.deepEqual(body.totals, { users: 2, anonymous_calls: 1, calls: 7 });
  const search = await call("/v1/projects/career-os/users?q=usr_2");
  assert.deepEqual(search.body.users.map((u) => u.userRef), ["usr_2"]);
});

test("sessions: a gap of more than 30 minutes starts a new one", async () => {
  const { body } = await call("/v1/projects/career-os/users/usr_1?range=7d");
  assert.equal(body.sessions.length, 2);
  const [latest, first] = body.sessions; // newest first
  assert.deepEqual([first.no, first.calls, first.errors], [1, 3, 1]);
  assert.deepEqual(first.names, ["roadmap_draft", "task_split"]);
  assert.deepEqual([latest.no, latest.calls, latest.fallbacks], [2, 2, 1]);
  assert.ok(new Date(latest.endedAt) > new Date(latest.startedAt), "ends after its last call finishes");
  assert.equal(body.latest.length, 5, "this user's latest calls");
  assert.equal((await call("/v1/projects/career-os/users/nobody")).status, 404);
});

test("filters: model, user, version, name, tag, slowness, dates — and they combine", async () => {
  const list = async (qs) => (await call(`/v1/projects/career-os/traces?${qs}`)).body;
  assert.equal((await list("model=gemini-3.7-flash")).traces.length, 1);
  assert.equal((await list("user=usr_1")).traces.length, 5);
  assert.equal((await list("version=planner%20v2")).traces.length, 1);
  assert.equal((await list("name=code_audit")).traces.length, 1);
  assert.equal((await list("tag=plan%3Dpro")).traces.length, 2);
  assert.equal((await list("minMs=3000")).traces.length, 2);
  assert.equal((await list(`from=${encodeURIComponent(minsAgo(100))}`)).traces.length, 2);
  assert.equal((await list("user=usr_1&tag=plan%3Dpro&minMs=4500")).traces.length, 1, "all filters apply together");
  assert.equal((await list("q=usr_2")).traces.length, 1, "search also looks at the user");

  const counts = (await list("user=usr_1&status=error")).counts;
  assert.deepEqual(counts, { all: 5, success: 3, fallback: 1, error: 1 }, "tab counts follow the other filters");

  assert.equal((await call("/v1/projects/career-os/traces?tag=noequals")).status, 400);
  assert.equal((await call("/v1/projects/career-os/traces?from=yesterday")).status, 400);
});

test("filter choices list what the project has", async () => {
  const { body } = await call("/v1/projects/career-os/trace-facets");
  assert.deepEqual(body.models, ["gemini-3.7-flash", "gemini-3.8-flash", "llama-3.3-70b"]);
  assert.deepEqual(body.versions, ["planner v1", "planner v2"]);
  assert.ok(body.names.includes("code_audit"));
});

test("CSV cells: quoted when needed, formulas made harmless", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell("a, b"), '"a, b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(42), "42");
});

test("CSV export: filtered rows, a download name, and an audit entry", async () => {
  const all = await call("/v1/projects/career-os/exports/traces.csv");
  assert.equal(all.status, 200);
  assert.match(all.headers.get("content-disposition"), /attachment; filename="career-os-traces-\d{4}-\d{2}-\d{2}\.csv"/);
  const lines = all.body.replace(/^\uFEFF/, "").trim().split("\r\n");
  assert.equal(lines[0], "trace_id,started_at,name,status,model,models_tried,latency_ms,tokens_in,tokens_out,cost_usd_estimate,user,prompt_version,error,tags");
  assert.equal(lines.length, 1 + 7);
  assert.ok(lines.some((l) => l.includes('"weekly_review, monthly"')), "commas inside a value are quoted");
  assert.ok(lines.some((l) => l.includes(`"'=HYPERLINK(""x"")"`)), "a formula in an error message is defused");

  const pro = await call("/v1/projects/career-os/exports/traces.csv?tag=plan%3Dpro");
  assert.equal(pro.body.trim().split("\r\n").length, 1 + 2, "uses the same filters as the list");

  const { body } = await call("/v1/projects/career-os/activity");
  assert.equal(body.activity[0].action, "export.csv");
});
