// Phase 12 tests: the admin page.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;

const { setClientForTests } = await import("../src/db.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");

let pg, server, base;
const cookies = {};
const ids = {};

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  const admin = await users.upsertFromGithub({ githubId: 1, login: "boss", name: "Boss", avatarUrl: null, email: "boss@example.com" });
  const maya = await users.upsertFromGoogle({ googleId: "g-maya", email: "maya@example.com", emailVerified: true, name: "Maya", avatarUrl: null });
  const ravi = await users.upsertFromGithub({ githubId: 3, login: "ravi", name: null, avatarUrl: null, email: null });
  for (const [k, u] of Object.entries({ admin, maya, ravi })) {
    ids[k] = u.id;
    cookies[k] = `tw_session=${await sessions.create(u.id, 30)}`;
  }
  // Ravi joined 40 days ago and hasn't been back.
  await pg.query(`UPDATE users SET created_at = now() - interval '40 days', last_seen_at = now() - interval '40 days' WHERE id = $1`, [ids.ravi]);
  // Only the admin's id is allowed.
  config.adminUserIds = [String(ids.admin)];

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(who, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(cookies[who] ? { cookie: cookies[who] } : {}), origin: "http://localhost:3000", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test("/v1/me says who is an admin", async () => {
  assert.equal((await call("admin", "GET", "/v1/me")).body.user.isAdmin, true);
  assert.equal((await call("maya", "GET", "/v1/me")).body.user.isAdmin, false);
});

test("only the admin can open the admin page; others get 404 or 401", async () => {
  assert.equal((await call("maya", "GET", "/v1/admin/overview")).status, 404);
  assert.equal((await call(null, "GET", "/v1/admin/overview")).status, 401);
  assert.equal((await call("admin", "GET", "/v1/admin/overview")).status, 200);
});

test("counts people, sign-in methods, projects and activity", async () => {
  // Maya makes a project and sends one trace with a private prompt.
  const p = await call("maya", "POST", "/v1/projects", { name: "Maya app" });
  assert.equal(p.status, 201);
  await pg.query(
    `INSERT INTO traces (id, project_id, name, status, latency_ms, started_at, input)
     VALUES (gen_random_uuid(), $1, 'ask', 'success', 100, now(), '{"prompt":"my secret plan"}')`,
    [p.body.project.id],
  );

  const { body } = await call("admin", "GET", "/v1/admin/overview?days=7");
  assert.equal(body.days, 7);
  assert.equal(body.totals.users, 3);
  assert.equal(body.totals.new_7d, 2); // Ravi joined 40 days ago
  assert.equal(body.totals.active_7d, 2);
  assert.equal(body.totals.active_30d, 2);
  assert.equal(body.totals.github_only, 2);
  assert.equal(body.totals.google_only, 1);
  assert.equal(body.totals.with_project, 1);
  assert.equal(body.totals.sending_traces, 1);
  assert.equal(body.projects, 1);
  assert.equal(body.traces_30d, 1);

  // A bar for every day, today's included.
  assert.equal(body.signups.length, 7);
  assert.equal(body.signups.at(-1).count, 2);

  // Newest first, with what each person did.
  assert.deepEqual(body.users.map((u) => u.login), ["maya", "boss", "ravi"]);
  const maya = body.users[0];
  assert.equal(maya.google, true);
  assert.equal(maya.github, false);
  assert.equal(maya.projects_owned, 1);
  assert.equal(maya.traces_30d, 1);

  // Never anyone's prompts or answers.
  assert.ok(!JSON.stringify(body).includes("my secret plan"));
});

test("days must be 7, 30 or 90", async () => {
  assert.equal((await call("admin", "GET", "/v1/admin/overview?days=5")).status, 400);
  assert.equal((await call("admin", "GET", "/v1/admin/overview?days=90")).body.signups.length, 90);
});

test("using the site updates 'last seen', at most every 10 minutes", async () => {
  await pg.query(`UPDATE users SET last_seen_at = now() - interval '2 hours' WHERE id = $1`, [ids.ravi]);
  await call("ravi", "GET", "/v1/projects");
  const [{ fresh }] = (await pg.query(`SELECT last_seen_at > now() - interval '1 minute' AS fresh FROM users WHERE id = $1`, [ids.ravi])).rows;
  assert.equal(fresh, true);

  // Seen 5 minutes ago → not written again.
  await pg.query(`UPDATE users SET last_seen_at = now() - interval '5 minutes' WHERE id = $1`, [ids.ravi]);
  await call("ravi", "GET", "/v1/projects");
  const [{ old }] = (await pg.query(`SELECT last_seen_at < now() - interval '4 minutes' AS old FROM users WHERE id = $1`, [ids.ravi])).rows;
  assert.equal(old, true);
});

test("without ADMIN_USER_IDS nobody is an admin", async () => {
  const saved = config.adminUserIds;
  config.adminUserIds = [];
  try {
    assert.equal((await call("admin", "GET", "/v1/admin/overview")).status, 404);
  } finally {
    config.adminUserIds = saved;
  }
});
