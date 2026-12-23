// The local-only sign-in shortcut (DEV_LOGIN_AS).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.DEV_LOGIN_AS = "Krishna";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;

const { setClientForTests } = await import("../src/db.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");

let server, base;
before(async () => {
  const pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));
  await users.upsertFromGithub({ githubId: 1, login: "krishna", name: null, avatarUrl: null, email: null });
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("DEV_LOGIN_AS signs in the existing user without GitHub", async () => {
  const res = await fetch(`${base}/auth/github`, { redirect: "manual" });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "http://localhost:3000/app");
  const cookie = res.headers.get("set-cookie").split(";")[0];
  const me = await fetch(`${base}/v1/me`, { headers: { cookie } }).then((r) => r.json());
  assert.equal(me.user.login, "krishna");
});
