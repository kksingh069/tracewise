// Sign in with Google: the full round trip against a stand-in Google, PKCE, and account linking.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;
delete process.env.DEV_LOGIN_AS;

const { setClientForTests } = await import("../src/db.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const { useMailForTests } = await import("../src/lib/mail.js");
const users = await import("../src/models/users.js");
const { challengeFor } = await import("../src/services/google.js");

let pg, app, fake, base;
let profile = {};
let lastTokenRequest = null;

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  // A stand-in for Google's token and profile addresses.
  fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.url === "/token") {
        lastTokenRequest = Object.fromEntries(new URLSearchParams(body));
        return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ access_token: "google-token" }));
      }
      if (req.url === "/userinfo" && req.headers.authorization === "Bearer google-token") {
        return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(profile));
      }
      res.writeHead(404).end();
    });
  });
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  const g = `http://127.0.0.1:${fake.address().port}`;
  Object.assign(config.google, { clientId: "gid", clientSecret: "gsecret" });
  config.google.endpoints = { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: `${g}/token`, userinfo: `${g}/userinfo` };

  app = createApp().listen(0);
  await new Promise((r) => app.once("listening", r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => {
  app.close();
  fake.close();
});

const cookiesFrom = (res) =>
  Object.fromEntries((res.headers.getSetCookie?.() || []).map((c) => c.split(";")[0].split("=")));

// Walks the whole sign-in: start → (Google) → callback. Returns where we ended up and the session cookie.
async function signInWithGoogle(next = "") {
  const start = await fetch(`${base}/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`, { redirect: "manual" });
  const to = new URL(start.headers.get("location"));
  const jar = cookiesFrom(start);
  const back = await fetch(`${base}/auth/google/callback?code=abc&state=${to.searchParams.get("state")}`, {
    redirect: "manual",
    headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") },
  });
  return { to, jar, location: back.headers.get("location"), session: cookiesFrom(back).tw_session };
}

test("providers say which buttons to show", async () => {
  const p = await (await fetch(`${base}/auth/providers`)).json();
  assert.equal(p.google, true);
});

test("the trip to Google asks for openid email profile, with PKCE", async () => {
  profile = { sub: "g-1", email: "new.person@gmail.com", email_verified: true, name: "New Person", picture: "https://x/p.png" };
  const { to, jar, location, session } = await signInWithGoogle("/invite/twinv_abc");
  assert.equal(to.origin + to.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(to.searchParams.get("scope"), "openid email profile");
  assert.equal(to.searchParams.get("redirect_uri"), "http://localhost:3000/api/auth/google/callback");
  assert.equal(to.searchParams.get("code_challenge_method"), "S256");
  // The verifier stays in our cookie; Google only ever sees its hash until the swap.
  assert.equal(to.searchParams.get("code_challenge"), challengeFor(jar.tw_pkce));
  assert.equal(lastTokenRequest.code_verifier, jar.tw_pkce);
  assert.equal(location, "http://localhost:3000/invite/twinv_abc", "comes back to where it was heading");
  assert.ok(session, "signed in");
  const [u] = (await pg.sql`SELECT login, email, google_id, github_id FROM users WHERE google_id = 'g-1'`).rows;
  assert.deepEqual(u, { login: "new-person", email: "new.person@gmail.com", google_id: "g-1", github_id: null });
});

test("a wrong state is refused", async () => {
  const start = await fetch(`${base}/auth/google`, { redirect: "manual" });
  const jar = cookiesFrom(start);
  const back = await fetch(`${base}/auth/google/callback?code=abc&state=forged`, {
    redirect: "manual",
    headers: { cookie: `tw_oauth_state=${jar.tw_oauth_state}; tw_pkce=${jar.tw_pkce}` },
  });
  assert.equal(back.headers.get("location"), "http://localhost:3000/?error=login_expired");
});

test("same verified email: Google joins the existing GitHub account", async () => {
  const gh = await users.upsertFromGithub({ githubId: 77, login: "kksingh069", name: "Krishna", avatarUrl: null, email: "kk@example.com" });
  profile = { sub: "g-77", email: "KK@example.com", email_verified: true, name: "Krishna K" };
  await signInWithGoogle();
  const rows = (await pg.sql`SELECT id, login, github_id, google_id FROM users WHERE lower(email) = 'kk@example.com'`).rows;
  assert.equal(rows.length, 1, "still one account");
  assert.deepEqual([rows[0].id, rows[0].login, rows[0].google_id], [gh.id, "kksingh069", "g-77"]);
});

test("an UNverified Google email never joins someone else's account", async () => {
  await users.upsertFromGithub({ githubId: 88, login: "victim", name: null, avatarUrl: null, email: "victim@example.com" });
  profile = { sub: "g-attacker", email: "victim@example.com", email_verified: false, name: "Attacker" };
  await signInWithGoogle();
  const victim = (await pg.sql`SELECT google_id FROM users WHERE github_id = 88`).rows[0];
  assert.equal(victim.google_id, null, "the victim's account is untouched");
  const attacker = (await pg.sql`SELECT email FROM users WHERE google_id = 'g-attacker'`).rows[0];
  assert.equal(attacker.email, null, "and the unverified email isn't stored");
});

test("GitHub joins an account that started with Google", async () => {
  profile = { sub: "g-50", email: "maya@example.com", email_verified: true, name: "Maya" };
  await signInWithGoogle();
  await users.upsertFromGithub({ githubId: 50, login: "maya-dev", name: "Maya", avatarUrl: null, email: "maya@example.com" });
  const rows = (await pg.sql`SELECT github_id, google_id, login FROM users WHERE email = 'maya@example.com'`).rows;
  assert.deepEqual(rows.map((r) => [String(r.github_id), r.google_id, r.login]), [["50", "g-50", "maya-dev"]], "one account with both");
});

test("signing in again with Google finds the same account", async () => {
  profile = { sub: "g-1", email: "new.person@gmail.com", email_verified: true, name: "New Person" };
  await signInWithGoogle();
  const n = (await pg.sql`SELECT count(*)::int AS n FROM users WHERE google_id = 'g-1'`).rows[0].n;
  assert.equal(n, 1);
});

test("a new account gets a welcome, a later sign-in a notice, and a broken mailbox stops nobody", async () => {
  const letters = [];
  useMailForTests((m) => letters.push(m));
  profile = { sub: "g-mail", email: "mira@example.com", email_verified: true, name: "Mira Sen" };
  await signInWithGoogle();
  await signInWithGoogle();
  assert.deepEqual(letters.map((m) => [m.to, m.subject]), [["mira@example.com", "Welcome to Tracewise"], ["mira@example.com", "New sign-in to Tracewise"]]);
  useMailForTests(() => { throw new Error("refused"); });
  assert.ok((await signInWithGoogle()).session);
  useMailForTests(null);
});
