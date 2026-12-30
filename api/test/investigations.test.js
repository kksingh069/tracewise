// The Investigator: the report behind an alert, and a fix tested on real calls.
// Google is a small local stand-in, so no real key or internet is needed.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;

const { setClientForTests } = await import("../src/db.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const apiKeys = await import("../src/models/apiKeys.js");
const { useMailForTests } = await import("../src/lib/mail.js");
const { decide } = await import("../src/services/verdict.js");
const { splitInput, pickCases } = await import("../src/services/fixer.js");

const OLD = "You plan learning. Reply with a plan.";
const NEW = "You plan learning. Reply ONLY with JSON: {\"steps\": []}.";
let pg, server, google, base, cookie, viewerCookie, apiKey, projectId, ownerId;
let mails = [];
let asked = []; // every text that reached "Google"
let googleMode = "ok";

function fakeGoogle(req, res) {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw);
    const text = body.contents[0].parts[0].text;
    asked.push(text);
    if (googleMode === "limit") return res.writeHead(429, { "content-type": "application/json" }).end("{}");
    const answer = (t) =>
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }));
    const schema = body.generationConfig?.responseSchema?.properties;
    if (schema?.new_prompt)
      return answer(JSON.stringify({ why: "The prompt never asks for JSON.", new_prompt: googleMode === "same" ? OLD : NEW, changes: ["Asked for JSON only"], right_answer_rule: "Lists the steps", answer_is_json: true }));
    if (schema?.scores) return answer(JSON.stringify({ scores: [...text.matchAll(/<<<ANSWER (\w)\n/g)].map(([, id]) => ({ id, score: 9, reason: "ok" })) }));
    return answer(text.startsWith(NEW) || googleMode === "works" ? '{"steps":["SELECT $& JOIN"]}' : "Sure! First learn SELECT.");
  });
}

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));
  useMailForTests(async (m) => void mails.push(m));
  google = http.createServer(fakeGoogle);
  await new Promise((r) => google.listen(0, "127.0.0.1", r));
  config.lab.endpoint = `http://127.0.0.1:${google.address().port}/v1beta`;
  const owner = await users.upsertFromGithub({ githubId: 1, login: "owner", name: null, avatarUrl: null, email: "owner@example.com" });
  const viewer = await users.upsertFromGithub({ githubId: 2, login: "viewer", name: null, avatarUrl: null, email: null });
  ownerId = owner.id;
  cookie = `tw_session=${await sessions.create(owner.id, 30)}`;
  viewerCookie = `tw_session=${await sessions.create(viewer.id, 30)}`;
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  await call("POST", "/v1/projects", { name: "Career OS" });
  [{ id: projectId }] = (await pg.sql`SELECT id FROM projects WHERE slug = 'career-os'`).rows;
  await pg.sql`INSERT INTO project_members (project_id, user_id, role) VALUES (${projectId}, ${viewer.id}, 'viewer')`;
  apiKey = (await apiKeys.create(projectId, "Test")).key;
});
after(() => {
  server.close();
  google.close();
});
beforeEach(async () => {
  mails = [];
  asked = [];
  googleMode = "ok";
  config.lab.apiKey = "test-gemini-key";
  await pg.exec("DELETE FROM traces; DELETE FROM investigations; DELETE FROM alert_events; DELETE FROM eval_sets; UPDATE alert_rules SET status = 'ok', last_checked_at = NULL; UPDATE projects SET ai_fixes = false");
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

const P = "/v1/projects/career-os";
const failedTry = (errorCode, extra = {}) => ({ provider: "gemini", model: "gemini-3.8-flash", ok: false, httpStatus: 503, errorCode, latencyMs: 300, ...extra });
const okTry = { provider: "gemini", model: "gemini-3.8-flash", ok: true, httpStatus: 200, latencyMs: 700 };

function trace(over = {}, minutesAgo = 5) {
  const status = over.status || "success";
  return {
    id: randomUUID(),
    name: "roadmap_draft",
    status,
    promptVersion: "planner v1",
    startedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    latencyMs: 900,
    finalModel: status === "error" ? null : "gemini-3.8-flash",
    tokensIn: 100,
    tokensOut: 100,
    userRef: "usr_1",
    attempts: status === "success" ? [okTry] : [failedTry("server_error")],
    ...over,
  };
}
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

async function ingest(traces) {
  const res = await fetch(`${base}/v1/ingest/traces`, { method: "POST", headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" }, body: JSON.stringify({ traces }) });
  assert.equal(res.status, 202, await res.clone().text());
}
async function look(metric = "error_rate", windowMinutes = 60) {
  const made = await call("POST", `${P}/investigations`, { metric, windowMinutes });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  return (await call("GET", `${P}/investigations/${made.body.id}`)).body.investigation;
}
const badAnswer = (i, over = {}) =>
  trace({ status: "error", error: "Unexpected token S in JSON", input: { system: OLD, user: `Learn SQL ${i}` }, attempts: [failedTry("error", { httpStatus: null })], ...over }, 5 + i);

test("a provider outage is named, with numbers, and no prompt fix is offered", async () => {
  await ingest([...many(20, () => trace({}, 3 * 1440)), ...many(4, () => trace()), ...many(6, (i) => trace({ status: "error", userRef: `usr_${i % 3}` }))]);
  const inv = await look();
  assert.equal(inv.verdict.kind, "provider");
  assert.equal(inv.verdict.side, "provider");
  assert.match(inv.verdict.title, /Google Gemini was having problems/);
  assert.match(inv.verdict.evidence.join(" "), /6 of 10 calls failed \(60%\)\. In the 7 days before it was 0%/);
  assert.match(inv.verdict.evidence.join(" "), /3 users affected/);
  assert.equal(inv.facts.totals.calls_before, 20);
  assert.equal(inv.facts.timeline.reduce((n, x) => n + x.bad, 0), 6);
  assert.equal(inv.facts.examples.length, 5);
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/fix`)).body.error.code, "prompt_cannot_help");
  assert.equal(asked.length, 0, "the report itself never calls an AI");
});

test("a new prompt version that breaks answers is caught", async () => {
  await ingest([...many(20, () => trace({}, 2 * 1440)), ...many(5, () => trace()), ...many(6, (i) => badAnswer(i, { promptVersion: "planner v2" }))]);
  const inv = await look();
  assert.equal(inv.verdict.kind, "version");
  assert.match(inv.verdict.title, /planner v2/);
  assert.equal(inv.verdict.promptCanHelp, true);
});

test("a new version isn't blamed for the provider's errors", async () => {
  await ingest([...many(20, () => trace({}, 2 * 1440)), ...many(5, () => trace()), ...many(6, () => trace({ status: "error", promptVersion: "planner v2" }))]);
  assert.equal((await look()).verdict.kind, "provider");
});

test("rate limits, refused keys, lost time, long answers, one busy user", async () => {
  await ingest(many(5, () => trace({ status: "fallback", attempts: [failedTry("rate_limit", { httpStatus: 429 }), okTry] })));
  assert.equal((await look("fallback_rate")).verdict.kind, "limit");
  await pg.exec("DELETE FROM traces");
  await ingest(many(5, () => trace({ status: "error", attempts: [failedTry("auth_error", { httpStatus: 401 })] })));
  assert.equal((await look()).verdict.kind, "key");
  await pg.exec("DELETE FROM traces");
  await ingest([...many(3, () => trace()), ...many(5, () => trace({ status: "fallback", latencyMs: 9000, attempts: [failedTry("timeout", { latencyMs: 8000 }), okTry] }))]);
  assert.equal((await look("p95_ms")).verdict.kind, "retries");
  await pg.exec("DELETE FROM traces");
  await ingest([...many(10, () => trace({}, 2 * 1440)), ...many(5, () => trace({ latencyMs: 9000, tokensOut: 900 }))]);
  assert.equal((await look("p95_ms")).verdict.kind, "long_answers");
  await pg.exec("DELETE FROM traces");
  await ingest([...many(12, () => trace({ userRef: "usr_loop" })), ...many(4, () => trace())]);
  assert.equal((await look("cost_usd", 1440)).verdict.kind, "one_user");
  await pg.exec("DELETE FROM traces");
  assert.equal((await look()).verdict.kind, "none");
});

test("the app is blamed only when a model really answered", () => {
  const facts = { totals: { calls: 4, bad: 4, bad_answered: 4, calls_before: 0, bad_before: 0, users: 0 }, groups: { feature: [], version: [], model: [], user: [] }, failures: [] };
  assert.equal(decide("error_rate", facts).kind, "app");
  facts.totals.bad_answered = 0;
  assert.equal(decide("error_rate", facts).side, "unclear");
});

test("a firing alert writes its own report and says the reason in the email", async () => {
  await ingest(many(12, () => trace({ status: "error" })));
  const { body } = await call("GET", `${P}/alerts`);
  const fired = body.events.find((e) => e.kind === "fired" && /error rate/i.test(e.title));
  assert.ok(fired.report_id);
  const { investigation } = (await call("GET", `${P}/investigations/${fired.report_id}`)).body;
  assert.equal(investigation.alert_title, fired.title);
  const mail = mails.find((m) => /error rate/i.test(m.subject));
  assert.match(mail.text, /Google Gemini was having problems/);
  assert.match(mail.html, new RegExp(`/career-os/investigator/${fired.report_id}`));
  assert.equal(asked.length, 0);
});

test("before migration 012, alerts still work and the page says it isn't ready", async () => {
  await pg.exec("ALTER TABLE investigations RENAME TO hidden");
  try {
    await ingest(many(12, () => trace({ status: "error" })));
    const { status, body } = await call("GET", `${P}/alerts`);
    assert.equal(status, 200);
    assert.ok(body.events.some((e) => e.kind === "fired"));
    assert.equal((await call("GET", `${P}/investigations`)).body.error.code, "investigator_not_ready");
  } finally {
    await pg.exec("ALTER TABLE hidden RENAME TO investigations");
  }
});

test("a fix needs the owner's OK, is tested on the real calls, and is approved once", async () => {
  await ingest([trace({ input: { system: OLD, user: "Learn CSS" }, output: { steps: ["Flexbox"] } }), ...many(5, (i) => badAnswer(i))]);
  const inv = await look();
  assert.equal(inv.verdict.kind, "answer");
  const fixUrl = `${P}/investigations/${inv.id}/fix`;
  assert.equal((await call("POST", fixUrl)).body.error.code, "ai_not_allowed");
  assert.equal(asked.length, 0, "no prompt leaves before the owner allows it");
  assert.equal((await call("PUT", `${P}/ai-fixes`, { enabled: true }, viewerCookie)).status, 403);
  await call("PUT", `${P}/ai-fixes`, { enabled: true });
  assert.equal((await call("POST", fixUrl, undefined, viewerCookie)).status, 403);

  const { status, body } = await call("POST", fixUrl);
  assert.equal(status, 201);
  assert.equal(body.fix.result, "better");
  assert.deepEqual(body.fix.score, { total: 4, current: 0, new: 4 });
  assert.equal(body.fix.newPrompt, NEW);
  assert.deepEqual(body.fix.rows.map((r) => r.wasBad), [true, true, true, false]);
  assert.equal((await call("POST", fixUrl)).status, 409, "one fix per report");

  const ok = await call("POST", `${P}/investigations/${inv.id}/approve`);
  assert.equal(ok.status, 200);
  const { set } = (await call("GET", `${P}/evals/${ok.body.evalId}`)).body;
  assert.equal(set.cases.length, 4);
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/approve`)).status, 409);
});

test("no false wins: a prompt that already works, or doesn't get better, can't be approved", async () => {
  await call("PUT", `${P}/ai-fixes`, { enabled: true });
  await ingest(many(3, (i) => badAnswer(i)));
  googleMode = "works";
  let inv = await look();
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/fix`)).body.fix.result, "not_reproduced");
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/approve`)).status, 409);
  googleMode = "same";
  inv = await look();
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/fix`)).body.fix.result, "failed");
});

test("the free limit: a busy AI is 'try again', never a failed prompt, and there is a daily cap", async () => {
  await call("PUT", `${P}/ai-fixes`, { enabled: true });
  await ingest(many(3, (i) => badAnswer(i)));
  const inv = await look();
  googleMode = "limit";
  const { fix } = (await call("POST", `${P}/investigations/${inv.id}/fix`)).body;
  assert.equal(fix.result, "failed");
  assert.match(fix.reason, /free tier/);
  googleMode = "ok";
  assert.equal((await call("POST", `${P}/investigations/${inv.id}/fix`)).body.fix.result, "better", "a failed try can be repeated");
  await pg.exec("UPDATE investigations SET fix_tries = 3");
  const other = await look();
  assert.equal((await call("POST", `${P}/investigations/${other.id}/fix`)).body.error.code, "fix_limit");
});

test("other people's reports stay private", async () => {
  await ingest(many(3, () => trace({ status: "error" })));
  const inv = await look();
  const stranger = await users.upsertFromGithub({ githubId: 9, login: "stranger", name: null, avatarUrl: null, email: null });
  const c = `tw_session=${await sessions.create(stranger.id, 30)}`;
  assert.equal((await call("GET", `${P}/investigations/${inv.id}`, undefined, c)).status, 404);
  assert.equal((await call("POST", `${P}/investigations`, { metric: "error_rate", windowMinutes: 60 }, viewerCookie)).status, 403);
});

test("reports are deleted with the traces they came from", async () => {
  await ingest([trace()]);
  await look();
  await pg.sql`UPDATE investigations SET created_at = now() - interval '91 days'`;
  await pg.exec("SELECT delete_expired_history()");
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM investigations")).rows[0].n, 0);
});

test("reading saved prompts: system + user, chat messages, and plain text", () => {
  assert.deepEqual(splitInput({ system: "a", user: "b" }), { system: "a", user: "b" });
  assert.deepEqual(splitInput([{ role: "system", content: "a" }, { role: "user", content: "b" }]), { system: "a", user: "b" });
  assert.equal(splitInput("just text"), null);
  assert.equal(splitInput(null), null);
  assert.equal(pickCases([{ input: "x", status: "error" }], () => true), null);
});
