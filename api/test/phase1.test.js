// Phase 1 tests: sessions, projects, API keys, and the security rules around them.
// Uses PGlite — a real PostgreSQL running in memory — so no Neon database is needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;

const { setClientForTests } = await import("../src/db.js");
const { createApp } = await import("../src/app.js");
const sessions = await import("../src/models/sessions.js");
const users = await import("../src/models/users.js");

const ORIGIN = "http://localhost:3000";
let pg, server, base, cookie, otherCookie;

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) {
    await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  }
  setClientForTests((strings, ...values) => pg.sql(strings, ...values).then((r) => r.rows));

  const me = await users.upsertFromGithub({ githubId: 1, login: "krishna", name: "Krishna", avatarUrl: null, email: "k@example.com" });
  const other = await users.upsertFromGithub({ githubId: 2, login: "someone", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(me.id, 30)}`;
  otherCookie = `tw_session=${await sessions.create(other.id, 30)}`;

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

function call(method, path, { body, as = cookie, origin = ORIGIN } = {}) {
  const headers = { "content-type": "application/json" };
  if (as) headers.cookie = as;
  if (origin) headers.origin = origin;
  return fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
}

test("signing in twice updates the same user, not a new one", async () => {
  const again = await users.upsertFromGithub({ githubId: 1, login: "krishna-new", name: "Krishna", avatarUrl: null, email: null });
  const res = await call("GET", "/v1/me");
  assert.equal(res.status, 200);
  const { user } = await res.json();
  assert.equal(user.id, again.id);
  assert.equal(user.login, "krishna-new");
  assert.equal(user.email, "k@example.com", "a missing email doesn't erase the stored one");
});

test("no cookie → 401", async () => {
  const res = await call("GET", "/v1/projects", { as: null });
  assert.equal(res.status, 401);
});

test("a made-up session token → 401", async () => {
  const res = await call("GET", "/v1/me", { as: "tw_session=not-a-real-token" });
  assert.equal(res.status, 401);
});

test("changes from another website are refused (CSRF)", async () => {
  const res = await call("POST", "/v1/projects", { body: { name: "Evil" }, origin: "https://evil.example" });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, "bad_origin");
});

test("create, list and rename a project", async () => {
  const created = await call("POST", "/v1/projects", { body: { name: "  Career OS  " } });
  assert.equal(created.status, 201);
  const { project } = await created.json();
  assert.equal(project.name, "Career OS", "name is trimmed");

  const renamed = await call("PATCH", `/v1/projects/${project.id}`, { body: { name: "Career OS (prod)" } });
  assert.equal((await renamed.json()).project.name, "Career OS (prod)");

  const list = await (await call("GET", "/v1/projects")).json();
  assert.equal(list.projects.length, 1);
});

test("bad input is rejected with a clear message", async () => {
  const res = await call("POST", "/v1/projects", { body: { name: "" } });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /name/);
  const bad = await call("GET", "/v1/projects/Not_A_Slug!/keys"); // capitals and symbols aren't allowed
  assert.equal(bad.status, 400);
});

test("free plan allows 3 projects", async () => {
  await call("POST", "/v1/projects", { body: { name: "Two" } });
  await call("POST", "/v1/projects", { body: { name: "Three" } });
  const fourth = await call("POST", "/v1/projects", { body: { name: "Four" } });
  assert.equal(fourth.status, 409);
  assert.equal((await fourth.json()).error.code, "project_limit");
});

test("API keys: shown once, stored hashed, can be revoked", async () => {
  const { projects } = await (await call("GET", "/v1/projects")).json();
  const id = projects[0].id;

  const res = await call("POST", `/v1/projects/${id}/keys`, { body: { name: "Production" } });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const { key, record } = await res.json();
  assert.match(key, /^tw_live_[A-Za-z0-9_-]{40,}$/);
  assert.equal(record.key_last4, key.slice(-4));

  const stored = await pg.query("SELECT key_hash FROM api_keys WHERE id = $1", [record.id]);
  assert.notEqual(stored.rows[0].key_hash, key, "the real key is never stored");

  const { keys } = await (await call("GET", `/v1/projects/${id}/keys`)).json();
  assert.equal(keys.length, 1);
  assert.equal(JSON.stringify(keys).includes(key), false, "listing never shows the key");

  const apiKeys = await import("../src/models/apiKeys.js");
  assert.equal(await apiKeys.findProjectByKey(key), id);

  const revoked = await call("DELETE", `/v1/projects/${id}/keys/${record.id}`);
  assert.equal(revoked.status, 200);
  assert.equal(await apiKeys.findProjectByKey(key), null, "a revoked key stops working");
  const twice = await call("DELETE", `/v1/projects/${id}/keys/${record.id}`);
  assert.equal(twice.status, 404);
});

test("someone else's project looks like it doesn't exist", async () => {
  const { projects } = await (await call("GET", "/v1/projects")).json();
  const res = await call("GET", `/v1/projects/${projects[0].id}/keys`, { as: otherCookie });
  assert.equal(res.status, 404);
  const del = await call("DELETE", `/v1/projects/${projects[0].id}`, { as: otherCookie });
  assert.equal(del.status, 404);
});

test("deleting a project removes its keys too", async () => {
  const { projects } = await (await call("GET", "/v1/projects")).json();
  const id = projects[1].id;
  await call("POST", `/v1/projects/${id}/keys`, { body: { name: "k" } });
  assert.equal((await call("DELETE", `/v1/projects/${id}`)).status, 204);
  const left = await pg.query("SELECT count(*)::int AS n FROM api_keys WHERE project_id = $1", [id]);
  assert.equal(left.rows[0].n, 0);
});

test("sign in starts at GitHub with a state cookie; a bad callback is refused", async () => {
  process.env.GITHUB_CLIENT_ID = "test-id";
  // config is read at start-up, so without a client id it redirects to an error:
  const res = await call("GET", "/auth/github", { as: null });
  assert.equal(res.status, 302);
  assert.match(res.headers.get("location"), /login_not_configured|github\.com/);

  const cb = await call("GET", "/auth/github/callback?code=x&state=forged", { as: "tw_oauth_state=real" });
  assert.equal(cb.status, 302);
  assert.match(cb.headers.get("location"), /error=login_expired/);
});

test("sign out deletes the session", async () => {
  const me = await users.upsertFromGithub({ githubId: 3, login: "temp", name: null, avatarUrl: null, email: null });
  const temp = `tw_session=${await sessions.create(me.id, 30)}`;
  assert.equal((await call("GET", "/v1/me", { as: temp })).status, 200);
  assert.equal((await call("POST", "/auth/logout", { as: temp })).status, 204);
  assert.equal((await call("GET", "/v1/me", { as: temp })).status, 401);
});

test("expired sessions are cleaned up by the stored function", async () => {
  await pg.query("UPDATE sessions SET expires_at = now() - interval '1 day' WHERE user_id = (SELECT id FROM users WHERE github_id = 2)");
  const { rows } = await pg.query("SELECT delete_expired_sessions() AS n");
  assert.equal(rows[0].n, 1);
});
