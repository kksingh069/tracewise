// Phase 5 tests: slugs, roles, invite links, the audit log, and sign-in "next".
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;

const { setClientForTests } = await import("../src/db.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const { slugify } = await import("../src/models/projects.js");

let pg, server, base;
const cookies = {};
const ids = {};

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));
  for (const [i, login] of ["owner", "maya", "ravi", "stranger"].entries()) {
    const u = await users.upsertFromGithub({ githubId: i + 1, login, name: null, avatarUrl: null, email: null });
    ids[login] = u.id;
    cookies[login] = `tw_session=${await sessions.create(u.id, 30)}`;
  }
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(who, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { cookie: cookies[who], origin: "http://localhost:3000", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const tokenOf = (link) => link.split("/invite/")[1];

test("slugs: made from the name, unique, and usable in addresses", async () => {
  assert.equal(slugify("Career OS!"), "career-os");
  assert.equal(slugify("   "), "project");
  const a = await call("owner", "POST", "/v1/projects", { name: "Career OS" });
  const b = await call("maya", "POST", "/v1/projects", { name: "Career OS" });
  assert.equal(a.body.project.slug, "career-os");
  assert.equal(b.body.project.slug, "career-os-2", "a second project with the same name gets -2");
  const bySlug = await call("owner", "GET", "/v1/projects/career-os");
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.body.project.role, "owner");
  assert.equal((await call("owner", "GET", "/v1/projects/career-os-2")).status, 404, "Maya's project is private");
  const app = await call("owner", "POST", "/v1/projects", { name: "App" });
  assert.equal(app.body.project.slug, "app-2", "reserved words like 'app' are skipped");
});

test("invite link: owner creates it, a teammate joins once with that role", async () => {
  const inv = await call("owner", "POST", "/v1/projects/career-os/invites", { role: "viewer" });
  assert.equal(inv.status, 201);
  assert.match(inv.body.link, /^http:\/\/localhost:3000\/invite\/twinv_/);
  const token = tokenOf(inv.body.link);

  const preview = await call("ravi", "GET", `/v1/invites/${token}`);
  assert.deepEqual([preview.body.invite.state, preview.body.invite.role, preview.body.invite.project.name], ["open", "viewer", "Career OS"]);

  const join = await call("ravi", "POST", `/v1/invites/${token}/accept`);
  assert.deepEqual(join.body, { project: { slug: "career-os" }, joined: true });
  assert.equal((await call("ravi", "GET", "/v1/projects/career-os")).body.project.role, "viewer");

  const again = await call("stranger", "POST", `/v1/invites/${token}/accept`);
  assert.equal(again.status, 410, "a link works only once");
  assert.equal((await call("stranger", "GET", "/v1/projects/career-os")).status, 404);
});

test("roles: viewers read, members manage keys, owners manage people", async () => {
  // Ravi is a viewer.
  assert.equal((await call("ravi", "GET", "/v1/projects/career-os/overview")).status, 200);
  const denied = await call("ravi", "POST", "/v1/projects/career-os/keys", { name: "Mine" });
  assert.equal(denied.status, 403);
  assert.match(denied.body.error.message, /member.*viewer/);
  assert.equal((await call("ravi", "PATCH", "/v1/projects/career-os", { name: "Hacked" })).status, 403);

  // The owner makes Ravi a member; now he can create a key, but still can't rename.
  assert.equal((await call("owner", "PATCH", `/v1/projects/career-os/members/${ids.ravi}`, { role: "member" })).status, 200);
  assert.equal((await call("ravi", "POST", "/v1/projects/career-os/keys", { name: "Mine" })).status, 201);
  assert.equal((await call("ravi", "POST", "/v1/projects/career-os/invites", { role: "member" })).status, 403);
  assert.equal((await call("ravi", "DELETE", "/v1/projects/career-os")).status, 403);

  // The owner's own role can't be changed, and the owner can't leave.
  assert.equal((await call("owner", "PATCH", `/v1/projects/career-os/members/${ids.owner}`, { role: "viewer" })).status, 409);
  assert.equal((await call("owner", "DELETE", `/v1/projects/career-os/members/${ids.owner}`)).status, 409);
});

test("members list, cancelling invites, removing and leaving", async () => {
  const pending = await call("owner", "POST", "/v1/projects/career-os/invites", { role: "member" });
  let list = await call("owner", "GET", "/v1/projects/career-os/members");
  assert.deepEqual(list.body.members.map((m) => [m.login, m.role]), [["owner", "owner"], ["ravi", "member"]]);
  assert.equal(list.body.invites.length, 1, "owners see open invites");
  assert.equal((await call("ravi", "GET", "/v1/projects/career-os/members")).body.invites.length, 0, "others don't");

  const inviteId = list.body.invites[0].id;
  assert.equal((await call("owner", "DELETE", `/v1/projects/career-os/invites/${inviteId}`)).status, 204);
  const cancelled = await call("maya", "POST", `/v1/invites/${tokenOf(pending.body.link)}/accept`);
  assert.equal(cancelled.status, 410);

  // Ravi leaves on his own.
  assert.equal((await call("ravi", "DELETE", `/v1/projects/career-os/members/${ids.ravi}`)).status, 204);
  list = await call("owner", "GET", "/v1/projects/career-os/members");
  assert.equal(list.body.members.length, 1);
});

test("audit log records who did what", async () => {
  const { body } = await call("owner", "GET", "/v1/projects/career-os/activity");
  const actions = body.activity.map((a) => `${a.login}:${a.action}`);
  for (const expected of [
    "owner:project.created",
    "owner:invite.created",
    "ravi:member.joined",
    "owner:member.role_changed",
    "ravi:key.created",
    "owner:invite.revoked",
    "ravi:member.left",
  ]) {
    assert.ok(actions.includes(expected), `missing ${expected} in ${actions.join(", ")}`);
  }
  assert.equal(body.activity[0].action, "member.left", "newest first");
});

test("projects you were invited to don't count toward your 3", async () => {
  const inv = await call("owner", "POST", "/v1/projects/career-os/invites", { role: "viewer" });
  await call("maya", "POST", `/v1/invites/${tokenOf(inv.body.link)}/accept`);
  const mine = await call("maya", "GET", "/v1/projects");
  assert.deepEqual(mine.body.projects.map((p) => [p.slug, p.role]).sort(), [["career-os", "viewer"], ["career-os-2", "owner"]]);
  assert.equal((await call("maya", "POST", "/v1/projects", { name: "Second" })).status, 201);
  assert.equal((await call("maya", "POST", "/v1/projects", { name: "Third" })).status, 201);
});

test("bad invite links are refused", async () => {
  assert.equal((await call("ravi", "GET", "/v1/invites/not-a-token")).status, 400);
  assert.equal((await call("ravi", "GET", `/v1/invites/twinv_${"x".repeat(32)}`)).status, 404);
  const noCookie = await fetch(`${base}/v1/invites/twinv_${"x".repeat(32)}`);
  assert.equal(noCookie.status, 401);
});

test("sign-in remembers where to come back to, but only on our own site", async () => {
  process.env.GITHUB_CLIENT_ID ||= "x";
  const { config } = await import("../src/config.js");
  config.github.clientId = "id";
  config.github.clientSecret = "secret";
  const good = await fetch(`${base}/auth/github?next=/invite/twinv_abc`, { redirect: "manual" });
  assert.match(good.headers.get("set-cookie"), /tw_next=%2Finvite%2Ftwinv_abc/);
  const evil = await fetch(`${base}/auth/github?next=//evil.com`, { redirect: "manual" });
  assert.match(evil.headers.get("set-cookie"), /tw_next=%2Fapp/, "other sites fall back to /app");
});
