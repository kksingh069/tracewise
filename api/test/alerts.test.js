// Phase 6 tests: alert rules, notifications, budgets, the daily check.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
process.env.CRON_SECRET = "cron-test-secret";
delete process.env.DATABASE_URL;

const { setClientForTests } = await import("../src/db.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const traces = await import("../src/models/traces.js");
const apiKeys = await import("../src/models/apiKeys.js");
const { useMailForTests } = await import("../src/lib/mail.js");
const { costUsd } = await import("../src/lib/pricing.js");
const { checkWebhookUrl } = await import("../src/services/alerts.js");

let pg, server, hook, base, hookUrl, cookie, viewerCookie, apiKey;
let received = [];
let hookStatus = 200;

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  // A stand-in for Slack: records every message it gets.
  hook = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push(JSON.parse(body));
      res.writeHead(hookStatus).end("ok");
    });
  });
  await new Promise((r) => hook.listen(0, "127.0.0.1", r));
  hookUrl = `http://127.0.0.1:${hook.address().port}/services/T/B/x7Qa`;
  config.webhooks.allowedHosts.push("127.0.0.1");
  config.webhooks.allowHttp = true;

  const owner = await users.upsertFromGithub({ githubId: 1, login: "owner", name: null, avatarUrl: null, email: null });
  const viewer = await users.upsertFromGithub({ githubId: 2, login: "viewer", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(owner.id, 30)}`;
  viewerCookie = `tw_session=${await sessions.create(viewer.id, 30)}`;

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;

  await call("POST", "/v1/projects", { name: "Career OS" });
  const [{ id }] = await pg.sql`SELECT id FROM projects WHERE slug = 'career-os'`.then((r) => r.rows);
  await pg.sql`INSERT INTO project_members (project_id, user_id, role) VALUES (${id}, ${viewer.id}, 'viewer')`;
  apiKey = (await apiKeys.create(id, "Test")).key;
  recommended = (await pg.sql`SELECT name, metric, threshold::float8 AS threshold, enabled FROM alert_rules ORDER BY id`).rows;
  await pg.sql`DELETE FROM alert_rules`; // the tests below make their own rules
});
after(() => {
  server.close();
  hook.close();
});
beforeEach(() => {
  received = [];
  hookStatus = 200;
});

async function call(method, path, body, c = cookie) {
  const res = await fetch(base + path, {
    method,
    headers: { cookie: c, origin: "http://localhost:3000", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Sends traces like an app would, through the real ingest route.
async function ingest(statuses, tokens = 0) {
  const now = Date.now();
  const batch = statuses.map((status, i) => ({
    id: randomUUID(),
    name: "roadmap_draft",
    status,
    startedAt: new Date(now - (i + 1) * 1000).toISOString(),
    latencyMs: 800,
    finalModel: status === "error" ? null : "gemini-3.8-flash",
    tokensIn: tokens,
    tokensOut: tokens,
    attempts: [],
  }));
  const res = await fetch(`${base}/v1/ingest/traces`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ traces: batch }),
  });
  assert.equal(res.status, 202);
}

// Lets the next ingest check rules again (normally they're checked at most once a minute).
let recommended;
const forgetLastCheck = () => pg.sql`UPDATE alert_rules SET last_checked_at = NULL`;

test("only Slack and Discord webhook addresses are accepted", () => {
  config.webhooks.allowHttp = false;
  assert.equal(checkWebhookUrl("https://hooks.slack.com/services/T0/B0/abc"), null);
  assert.equal(checkWebhookUrl("https://discord.com/api/webhooks/1/abc"), null);
  assert.match(checkWebhookUrl("https://evil.com/hook"), /Slack|Discord/);
  assert.match(checkWebhookUrl("http://hooks.slack.com/x"), /https/);
  assert.match(checkWebhookUrl("https://discord.com/channels/1"), /Discord webhook/);
  assert.match(checkWebhookUrl("not a url"), /web address/);
  config.webhooks.allowHttp = true;
});

test("webhook: owner saves it, it's shown masked, the test message arrives", async () => {
  const bad = await call("PUT", "/v1/projects/career-os/webhook", { url: "https://example.com/x" });
  assert.equal(bad.status, 400);
  const saved = await call("PUT", "/v1/projects/career-os/webhook", { url: hookUrl });
  assert.deepEqual(saved.body.webhook, { set: true, display: "127.0.0.1/…/x7Qa" });
  assert.equal((await call("PUT", "/v1/projects/career-os/webhook", { url: hookUrl }, viewerCookie)).status, 403);

  const t = await call("POST", "/v1/projects/career-os/webhook/test");
  assert.equal(t.status, 200);
  assert.match(received[0].text, /\*Test\* · Alerts for Career OS will arrive here/);
  const page = await call("GET", "/v1/projects/career-os/alerts");
  assert.equal(JSON.stringify(page.body).includes("/services/T/B"), false, "the full address is never sent to the browser");
});

test("a rule fires once, stays quiet while firing, and resolves once", async () => {
  const created = await call("POST", "/v1/projects/career-os/alerts", {
    name: "Too many errors",
    metric: "error_rate",
    threshold: 20,
    windowMinutes: 60,
    minCalls: 5,
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.rule.status, "ok");

  // 2 errors out of 5 = 40% > 20% → fires.
  await ingest(["success", "success", "success", "error", "error"]);
  let { body } = await call("GET", "/v1/projects/career-os/alerts");
  assert.equal(body.rules[0].status, "firing");
  assert.equal(body.rules[0].last_value, 40);
  assert.equal(received.length, 1);
  assert.match(received[0].text, /\*Firing\* · Too many errors: Error rate is 40% over the last 1 hour \(limit 20%\)/);
  assert.match(received[0].text, /localhost:3000\/career-os\/investigator\/\d+/);

  // Still bad → no second message.
  await forgetLastCheck();
  await ingest(["error"]);
  assert.equal(received.length, 1, "no repeat while it keeps firing");

  // Lots of good calls → back under 20% → one "resolved" message.
  await forgetLastCheck();
  await ingest(Array(30).fill("success"));
  ({ body } = await call("GET", "/v1/projects/career-os/alerts"));
  assert.equal(body.rules[0].status, "ok");
  assert.equal(received.length, 2);
  assert.match(received[1].text, /\*Resolved\* · Too many errors/);
  assert.deepEqual(body.events.filter((e) => e.kind !== "test").map((e) => e.kind), ["resolved", "fired"]);
  assert.equal(body.events[0].delivered, true);
});

test("checks happen at most once a minute per rule", async () => {
  await pg.sql`UPDATE alert_rules SET last_checked_at = now()`;
  const before = await pg.sql`SELECT last_value FROM alert_rules`.then((r) => r.rows[0].last_value);
  await ingest(Array(20).fill("error"));
  const afterIngest = await pg.sql`SELECT status, last_value FROM alert_rules`.then((r) => r.rows[0]);
  assert.equal(String(afterIngest.last_value), String(before), "checked less than a minute ago → skipped");
  assert.equal(afterIngest.status, "ok");

  // "Check now" ignores the minute rule.
  const now = await call("POST", "/v1/projects/career-os/alerts/check");
  assert.deepEqual(now.body.changes, [{ rule: "Too many errors", status: "firing" }]);
});

test("too few calls: rate rules wait for enough data", async () => {
  await pg.sql`DELETE FROM traces`;
  await call("POST", "/v1/projects/career-os/alerts", { name: "Slow", metric: "p95_ms", threshold: 100, windowMinutes: 15, minCalls: 50 });
  const r = await call("POST", "/v1/projects/career-os/alerts/check");
  assert.equal(r.body.changes.some((c) => c.rule === "Slow"), false, "only a few calls → stays ok");
});

test("turning a rule off resets it; members can manage rules, viewers can't", async () => {
  const { body } = await call("GET", "/v1/projects/career-os/alerts");
  const rule = body.rules.find((r) => r.name === "Too many errors");
  assert.equal((await call("PATCH", `/v1/projects/career-os/alerts/${rule.id}`, { enabled: false }, viewerCookie)).status, 403);
  const off = await call("PATCH", `/v1/projects/career-os/alerts/${rule.id}`, { enabled: false });
  assert.deepEqual([off.body.rule.enabled, off.body.rule.status], [false, "ok"]);
  assert.equal((await call("POST", "/v1/projects/career-os/alerts", { name: "x", metric: "calls", threshold: 1, windowMinutes: 15 }, viewerCookie)).status, 403);
  assert.equal((await call("POST", "/v1/projects/career-os/alerts", { name: "x", metric: "latency", threshold: 1, windowMinutes: 15 })).status, 400);
  assert.equal((await call("DELETE", `/v1/projects/career-os/alerts/${rule.id}`)).status, 204);
});

test("budget: warns once at 80%, once at 100%", async () => {
  await pg.sql`DELETE FROM traces`;
  // Prices change, so the budget is set from today's price: three calls use 84% of it.
  const one = costUsd("gemini-3.8-flash", 100_000, 100_000);
  const budgetUsd = Number(((one * 3) / 0.84).toFixed(2));
  await call("PUT", "/v1/projects/career-os/budget", { budgetUsd });
  received = [];
  await ingest(["success", "success", "success"], 100_000); // 84%
  assert.equal(received.length, 1);
  assert.ok(
    received[0].text.includes(`*Budget 80%* · Career OS has used 84% of its monthly budget: $${(one * 3).toFixed(2)} of $${budgetUsd.toFixed(2)}`),
    received[0].text,
  );

  await ingest(["success"], 100_000); // 112%
  assert.equal(received.length, 2);
  assert.match(received[1].text, /\*Budget used up\* · Career OS has used its whole monthly budget/);

  await ingest(["success"], 100_000);
  assert.equal(received.length, 2, "no more budget messages this month");

  const { body } = await call("GET", "/v1/projects/career-os/alerts");
  assert.equal(body.budget.usd, budgetUsd);
  assert.ok(Math.abs(body.budget.spentUsd - one * 5) < 1e-9);
});

test("a broken webhook is recorded, not a crash", async () => {
  hookStatus = 500;
  const r = await call("POST", "/v1/projects/career-os/webhook/test");
  assert.equal(r.status, 502);
  assert.match(r.body.error.message, /Webhook answered 500/);
  const { body } = await call("GET", "/v1/projects/career-os/alerts");
  assert.deepEqual([body.events[0].kind, body.events[0].delivered], ["test", false]);
});

test("daily check needs the secret", async () => {
  assert.equal((await fetch(`${base}/cron/alerts`)).status, 401);
  const ok = await fetch(`${base}/cron/alerts`, { headers: { authorization: "Bearer cron-test-secret" } });
  assert.equal(ok.status, 200);
  assert.ok((await ok.json()).checked >= 1);
});

test("the project shows how many alerts are firing (for the red dot)", async () => {
  await pg.sql`UPDATE alert_rules SET status = 'firing', enabled = true`;
  const { body } = await call("GET", "/v1/projects/career-os");
  assert.ok(body.project.firing_alerts >= 1);
});

test("alerts are emailed to the owner, who can turn that off", async () => {
  const letters = [];
  useMailForTests((m) => letters.push(m));
  await pg.sql`UPDATE users SET email = 'owner@example.com' WHERE login = 'owner'`;
  await pg.sql`UPDATE projects SET webhook_url = NULL`;
  await pg.sql`DELETE FROM alert_rules`;
  await call("POST", "/v1/projects/career-os/alerts", { name: "Any <b>calls</b>", metric: "calls", threshold: 0, windowMinutes: 60, minCalls: 1 });
  const check = () => call("POST", "/v1/projects/career-os/alerts/check");
  await ingest(["success"]);
  await check();
  assert.equal(letters.length, 1);
  assert.equal(letters[0].to, "owner@example.com");
  assert.match(letters[0].subject, /^Career OS: Firing\. /);
  assert.doesNotMatch(letters[0].html, /<b>/);
  let { body } = await call("GET", "/v1/projects/career-os/alerts");
  assert.deepEqual([body.email.on, body.email.to, body.events[0].delivered], [true, "owner@example.com", true]);
  assert.equal((await call("GET", "/v1/projects/career-os/alerts", undefined, viewerCookie)).body.email.to, null);

  assert.equal((await call("PUT", "/v1/projects/career-os/alert-email", { enabled: false }, viewerCookie)).status, 403);
  await call("PUT", "/v1/projects/career-os/alert-email", { enabled: false });
  await pg.sql`UPDATE alert_rules SET status = 'ok'`;
  await check();
  assert.equal(letters.length, 1);

  // Gmail fails: written down, and the check carries on.
  await call("PUT", "/v1/projects/career-os/alert-email", { enabled: true });
  useMailForTests(() => { throw new Error("refused"); });
  await pg.sql`UPDATE alert_rules SET status = 'ok'`;
  assert.equal((await check()).status, 200);
  ({ body } = await call("GET", "/v1/projects/career-os/alerts"));
  assert.deepEqual([body.events[0].delivered, body.events[0].delivery_error], [false, "Email could not be sent"]);
  useMailForTests(null);
});

test("a new project starts with the recommended rules; an older one can add them", async () => {
  assert.deepEqual(recommended.map((r) => [r.metric, r.threshold, r.enabled]), [["error_rate", 5, true], ["p95_ms", 5000, true], ["fallback_rate", 20, true], ["cost_usd", 1, true]]);
  await pg.sql`DELETE FROM alert_rules`;
  await call("POST", "/v1/projects/career-os/alerts", { name: "Mine", metric: "error_rate", threshold: 30, windowMinutes: 60, minCalls: 1 });
  const path = "/v1/projects/career-os/alerts/recommended";
  assert.equal((await call("POST", path, undefined, viewerCookie)).status, 403);
  assert.deepEqual((await call("POST", path)).body.added, ["Slow responses", "Many fallbacks", "Daily cost"], "keeps your own error rule");
  assert.deepEqual((await call("POST", path)).body.added, [], "twice adds nothing");
});
