// Nobody can look into a project they don't belong to.
// The list of addresses comes from the app itself, so a new route is checked here
// the day it's added, without anyone having to remember.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
process.env.ADMIN_USER_IDS = "1";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;

const { setClientForTests } = await import("../src/db.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const apiKeys = await import("../src/models/apiKeys.js");
const { useMailForTests } = await import("../src/lib/mail.js");

const SECRET = "my private prompt";
let pg, server, base, admin, ravi, sara, raviProject;

const call = async (who, method, path, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { cookie: who, origin: "http://localhost:3000", "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  return { status: res.status, text, json: text.startsWith("{") ? JSON.parse(text) : null };
};

// Every "METHOD /v1/projects/:ref…" the app answers.
function projectRoutes(app) {
  const found = [];
  const walk = (stack) => {
    for (const layer of stack) {
      if (layer.route) for (const m of Object.keys(layer.route.methods)) found.push([m.toUpperCase(), layer.route.path]);
      else if (layer.handle?.stack) walk(layer.handle.stack);
    }
  };
  walk(app.router.stack);
  return found.filter(([, path]) => path.startsWith("/projects/:ref"));
}

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));
  useMailForTests(async () => {});
  const person = async (githubId, login) => {
    const u = await users.upsertFromGithub({ githubId, login, name: null, avatarUrl: null, email: `${login}@example.com` });
    return `tw_session=${await sessions.create(u.id, 30)}`;
  };
  admin = await person(1, "admin"); // the first account gets id 1
  ravi = await person(2, "ravi");
  sara = await person(3, "sara");

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  await call(ravi, "POST", "/v1/projects", { name: "Ravi secret app" });
  await call(sara, "POST", "/v1/projects", { name: "Sara app" });
  raviProject = (await pg.sql`SELECT id FROM projects WHERE slug = 'ravi-secret-app'`).rows[0].id;
});
after(() => {
  server.close();
  return pg.close();
});

test("an outsider gets 'not found' on every project address, by name and by number", async () => {
  const routes = projectRoutes(createApp());
  assert.ok(routes.length >= 40, `only found ${routes.length} routes`);
  for (const ref of ["ravi-secret-app", raviProject]) {
    for (const [method, path] of routes) {
      const url = "/v1" + path.replace(":ref", ref).replace(":traceId", randomUUID()).replace(/:\w+/g, "1");
      for (const [name, who] of [["sara", sara], ["admin", admin]]) {
        const res = await call(who, method, url);
        assert.equal(res.status, 404, `${name}: ${method} ${url} answered ${res.status} ${res.text.slice(0, 120)}`);
        assert.equal(res.json.error.code, "project_not_found", `${method} ${url}`);
      }
    }
  }
  assert.equal((await call(ravi, "GET", "/v1/projects/ravi-secret-app")).status, 200, "Ravi still has his project");
});

test("the number of someone else's call, key, rule or eval doesn't open in your own project", async () => {
  const P = "/v1/projects/ravi-secret-app";
  const { key } = await apiKeys.create(raviProject, "Test");
  const traceId = randomUUID();
  const sent = await fetch(`${base}/v1/ingest/traces`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ traces: [{ id: traceId, name: "chat", status: "error", startedAt: new Date().toISOString(), latencyMs: 900, input: SECRET, userRef: "u1" }] }),
  });
  assert.equal(sent.status, 202);
  await call(ravi, "POST", `${P}/alerts`, { name: "Errors", metric: "error_rate", threshold: 5, windowMinutes: 60, minCalls: 1 });
  await call(ravi, "POST", `${P}/investigations`, { metric: "error_rate", windowMinutes: 60 });
  const id = async (table) => (await pg.query(`SELECT id FROM ${table} WHERE project_id = $1 LIMIT 1`, [raviProject])).rows[0]?.id;
  const [keyId, ruleId, reportId] = [await id("api_keys"), await id("alert_rules"), await id("investigations")];
  assert.ok(keyId && ruleId && reportId);
  assert.match((await call(ravi, "GET", `${P}/traces/${traceId}`)).text, new RegExp(SECRET));

  const S = "/v1/projects/sara-app";
  for (const [method, path] of [
    ["GET", `/traces/${traceId}`],
    ["DELETE", `/keys/${keyId}`],
    ["DELETE", `/alerts/${ruleId}`],
    ["GET", `/investigations/${reportId}`],
  ]) {
    const res = await call(sara, method, S + path);
    assert.equal(res.status, 404, `${method} ${path} answered ${res.status}`);
    assert.doesNotMatch(res.text, new RegExp(SECRET));
  }
  assert.equal(await id("alert_rules"), ruleId, "Ravi's rule is still there");
});

test("your project list holds only your own projects", async () => {
  const mine = (await call(sara, "GET", "/v1/projects")).json.projects;
  assert.deepEqual(mine.map((p) => p.slug), ["sara-app"]);
});

test("only the admin sees the list of people, and never what's inside their projects", async () => {
  assert.equal((await call(sara, "GET", "/v1/admin/overview")).status, 404);
  const page = await call(admin, "GET", "/v1/admin/overview");
  assert.equal(page.status, 200);
  assert.match(page.text, /ravi/);
  assert.doesNotMatch(page.text, new RegExp(SECRET));
  assert.doesNotMatch(page.text, /Ravi secret app|ravi-secret-app/);
});
