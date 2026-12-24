// Phase 2 + 3 tests: sending traces with an API key, then listing and opening them.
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
const apiKeys = await import("../src/models/apiKeys.js");

let pg, server, base, cookie, projectId, key, otherKey;

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  const me = await users.upsertFromGithub({ githubId: 1, login: "krishna", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(me.id, 30)}`;
  projectId = (await projects.create(me.id, "Career OS")).id;
  key = (await apiKeys.create(projectId, "Production")).key;

  const other = await users.upsertFromGithub({ githubId: 2, login: "other", name: null, avatarUrl: null, email: null });
  otherKey = (await apiKeys.create((await projects.create(other.id, "Theirs")).id, "k")).key;

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const ingest = (traces, apiKey = key) =>
  fetch(`${base}/v1/ingest/traces`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ traces }),
  });
const get = (path) => fetch(base + path, { headers: { cookie } });

function trace(overrides = {}) {
  return {
    id: randomUUID(),
    name: "roadmap_draft",
    status: "fallback",
    startedAt: new Date().toISOString(),
    latencyMs: 2400,
    finalModel: "gemini-3.7-flash",
    input: { user: "Plan a React course" },
    output: { summary: "ok" },
    attempts: [
      { provider: "gemini", model: "gemini-3.8-flash", ok: false, httpStatus: 429, errorCode: "rate_limit", latencyMs: 300 },
      { provider: "gemini", model: "gemini-3.7-flash", ok: true, httpStatus: 200, latencyMs: 2100, tokensIn: 1200, tokensOut: 700 },
    ],
    ...overrides,
  };
}

test("ingest needs a valid API key", async () => {
  assert.equal((await ingest([trace()], "tw_live_nope")).status, 401);
  const res = await fetch(`${base}/v1/ingest/traces`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(res.status, 401);
});

test("ingest saves traces with their attempts", async () => {
  const t = trace();
  const res = await ingest([t, trace({ status: "success", attempts: [] })]);
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { accepted: 2, duplicates: 0, attempts: 2 });

  const { trace: saved } = await (await get(`/v1/projects/${projectId}/traces/${t.id}`)).json();
  assert.equal(saved.attempts.length, 2);
  assert.equal(saved.attempts[0].error_code, "rate_limit");
  assert.equal(saved.attempts[1].ok, true);
});

test("sending the same trace twice saves it once (safe retries)", async () => {
  const t = trace();
  await ingest([t]);
  const again = await (await ingest([t])).json();
  assert.deepEqual(again, { accepted: 0, duplicates: 1, attempts: 0 });
});

test("bad traces are rejected with a clear message", async () => {
  const res = await ingest([trace({ status: "maybe" })]);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /status/);
  assert.equal((await ingest([])).status, 400, "an empty batch is refused");
});

test("huge prompts are cut to 32,000 characters", async () => {
  const t = trace({ input: { user: "x".repeat(50_000) } });
  await ingest([t]);
  const { trace: saved } = await (await get(`/v1/projects/${projectId}/traces/${t.id}`)).json();
  assert.equal(saved.input.truncated, true);
  assert.ok(saved.input.preview.length <= 32_000);
});

test("a key can only write to its own project", async () => {
  const t = trace();
  await ingest([t], otherKey);
  assert.equal((await get(`/v1/projects/${projectId}/traces/${t.id}`)).status, 404);
});

test("list: newest first, filter by status, search, and counts", async () => {
  const old = trace({ name: "weekly_review", status: "error", startedAt: new Date(Date.now() - 86_400_000).toISOString(), attempts: [] });
  await ingest([old]);

  const all = await (await get(`/v1/projects/${projectId}/traces`)).json();
  assert.equal(all.traces.at(-1).id, old.id, "oldest is last");
  assert.equal(all.counts.error, 1);
  assert.ok(all.counts.all >= 5);

  const errors = await (await get(`/v1/projects/${projectId}/traces?status=error`)).json();
  assert.deepEqual(errors.traces.map((t) => t.id), [old.id]);

  const found = await (await get(`/v1/projects/${projectId}/traces?q=weekly`)).json();
  assert.equal(found.traces.length, 1);
  const none = await (await get(`/v1/projects/${projectId}/traces?q=${encodeURIComponent("100%")}`)).json();
  assert.equal(none.traces.length, 0, "% is searched as text, not a wildcard");
});

test("pages never skip or repeat a trace", async () => {
  const seen = new Set();
  let cursor = null;
  let pages = 0;
  do {
    const qs = new URLSearchParams({ limit: "2", ...(cursor ? { before: cursor } : {}) });
    const page = await (await get(`/v1/projects/${projectId}/traces?${qs}`)).json();
    for (const t of page.traces) {
      assert.equal(seen.has(t.id), false);
      seen.add(t.id);
    }
    cursor = page.nextCursor;
    pages++;
  } while (cursor && pages < 20);
  const total = (await (await get(`/v1/projects/${projectId}/traces`)).json()).counts.all;
  assert.equal(seen.size, total);
});

test("old example traces can be removed, and only those", async () => {
  const before = (await (await get(`/v1/projects/${projectId}`)).json()).project;
  await ingest([trace({ tags: { demo: true } }), trace({ tags: { demo: true } }), trace({ tags: { plan: "pro" } })]);
  const withDemo = (await (await get(`/v1/projects/${projectId}`)).json()).project;
  assert.equal(withDemo.demo_count, 2);
  const res = await fetch(`${base}/v1/projects/${projectId}/demo-traces`, { method: "DELETE", headers: { cookie, origin: "http://localhost:3000" } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).deleted, 2);
  const after = (await (await get(`/v1/projects/${projectId}`)).json()).project;
  assert.equal(after.demo_count, 0);
  assert.equal(after.trace_count, before.trace_count + 1); // the real one stays
  // The old "add demo traces" route is gone.
  const add = await fetch(`${base}/v1/projects/${projectId}/demo-traces`, { method: "POST", headers: { cookie, origin: "http://localhost:3000" } });
  assert.equal(add.status, 404);
});

test("a bad trace id or cursor is a 400, not a crash", async () => {
  assert.equal((await get(`/v1/projects/${projectId}/traces/not-a-uuid`)).status, 400);
  assert.equal((await get(`/v1/projects/${projectId}/traces?before=garbage`)).status, 400);
});
