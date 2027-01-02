// Phase 9 tests: prompt versions, the Prompt Lab, evals, retention.
// Google is replaced by a small local stand-in, so no real key or internet is needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

process.env.WEB_URL = "http://localhost:3000";
delete process.env.GROQ_API_KEY;
process.env.WEB_ORIGIN = "http://localhost:3000";
process.env.CRON_SECRET = "cron-test-secret";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;

const { setClientForTests } = await import("../src/db.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const { costUsd } = await import("../src/lib/pricing.js");
const users = await import("../src/models/users.js");
const sessions = await import("../src/models/sessions.js");
const apiKeys = await import("../src/models/apiKeys.js");
const { quickTips, choose } = await import("../src/services/lab.js");
const { runCheck } = await import("../src/services/evals.js");

const [LITE, MID, TOP] = config.lab.models;
let pg, server, google, base, cookie, viewerCookie, apiKey, projectId;
const googleCalls = [];
// How many "503 busy" replies a model gives before it answers (for the retry tests).
const busy = {};

// A stand-in for Google's Gemini API.
function fakeGoogle(req, res) {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw);
    const [, model, method] = req.url.match(/\/models\/([^:]+):(\w+)/);
    const text = body.contents[0].parts[0].text;
    googleCalls.push({ model, method });
    const reply = (obj, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(obj));

    if (req.headers["x-goog-api-key"] !== "test-gemini-key") return reply({ error: { message: "bad key" } }, 403);
    if (method === "countTokens") return reply({ totalTokens: Math.ceil(text.length / 4) });
    if (busy[model] > 0) {
      busy[model]--;
      return reply({ error: { message: "The model is overloaded." } }, 503);
    }

    const schema = body.generationConfig?.responseSchema;
    const usage = { promptTokenCount: Math.ceil(text.length / 4), candidatesTokenCount: 40 };
    const answer = (t) => reply({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: usage });

    if (schema?.properties?.shorter_prompt) {
      return answer(
        JSON.stringify({
          task: "plan",
          difficulty: "simple",
          answer_length: "short",
          shorter_prompt: "List 3 steps to learn SQL. Under 50 words.",
          changes: ["Removed polite filler", "Added a length limit"],
        }),
      );
    }
    if (schema?.properties?.scores) {
      // Every answer gets 8, except ones that mention "rambling", which get 4.
      const ids = [...text.matchAll(/<<<ANSWER (\w)\n([\s\S]*?)\nANSWER \1>>>/g)];
      return answer(JSON.stringify({ scores: ids.map(([, id, a]) => ({ id, score: a.includes("rambling") ? 4 : 8, reason: "ok" })) }));
    }
    // Ordinary answers: the strongest model rambles; the others answer neatly in JSON.
    if (model === TOP) return answer("Well, rambling on here about many steps and things you could do one day.");
    return answer('```json\n{"steps": ["SELECT", "JOIN", "GROUP BY"]}\n```');
  });
}

before(async () => {
  pg = new PGlite();
  for (const f of (await readdir("db/migrations")).sort()) await pg.exec(await readFile(`db/migrations/${f}`, "utf8"));
  setClientForTests((s, ...v) => pg.sql(s, ...v).then((r) => r.rows));

  google = http.createServer(fakeGoogle);
  await new Promise((r) => google.listen(0, "127.0.0.1", r));
  config.lab.endpoint = `http://127.0.0.1:${google.address().port}/v1beta`;

  const owner = await users.upsertFromGithub({ githubId: 1, login: "owner", name: null, avatarUrl: null, email: null });
  const viewer = await users.upsertFromGithub({ githubId: 2, login: "viewer", name: null, avatarUrl: null, email: null });
  cookie = `tw_session=${await sessions.create(owner.id, 30)}`;
  viewerCookie = `tw_session=${await sessions.create(viewer.id, 30)}`;

  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;

  await call("POST", "/v1/projects", { name: "Career OS" });
  [{ id: projectId }] = await pg.sql`SELECT id FROM projects WHERE slug = 'career-os'`.then((r) => r.rows);
  await pg.sql`INSERT INTO project_members (project_id, user_id, role) VALUES (${projectId}, ${viewer.id}, 'viewer')`;
  apiKey = (await apiKeys.create(projectId, "Test")).key;
});
after(() => {
  server.close();
  google.close();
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

async function ingest(traces) {
  const res = await fetch(`${base}/v1/ingest/traces`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ traces }),
  });
  assert.equal(res.status, 202);
}

const trace = (version, status, latencyMs, tokens, ago = 60_000) => ({
  id: randomUUID(),
  name: "roadmap_draft",
  status,
  promptVersion: version,
  startedAt: new Date(Date.now() - ago).toISOString(),
  latencyMs,
  finalModel: status === "error" ? null : "gemini-3.8-flash",
  tokensIn: tokens,
  tokensOut: tokens,
  attempts: [],
});

test("quick tips spot filler, missing length and missing format", () => {
  const ids = quickTips("Could you please kindly write about SQL for me, thanks").map((t) => t.id);
  assert.ok(ids.includes("filler") && ids.includes("length") && ids.includes("format"));
  assert.deepEqual(quickTips("List 3 SQL tips as bullets, under 50 words."), []);
});

test("checks: contains, not_contains, json, word limits", () => {
  assert.equal(runCheck({ type: "contains", value: "STEPS" }, '{"steps": 1}'), true);
  assert.equal(runCheck({ type: "not_contains", value: "sorry" }, "Sorry, no"), false);
  assert.equal(runCheck({ type: "json" }, '```json\n{"a":1}\n```'), true);
  assert.equal(runCheck({ type: "json" }, "not json"), false);
  assert.equal(runCheck({ type: "max_words", value: 3 }, "one two three four"), false);
  assert.equal(runCheck({ type: "min_words", value: 2 }, "one two"), true);
});

test("choose: the cheapest answer within 1 point of the best wins", () => {
  const pick = choose([
    { model: "big", variant: "original", ok: true, score: 9, costUsd: 0.01, latencyMs: 900 },
    { model: "small", variant: "shorter", ok: true, score: 8, costUsd: 0.001, latencyMs: 300 },
    { model: "tiny", variant: "shorter", ok: true, score: 5, costUsd: 0.0001, latencyMs: 200 },
  ]);
  assert.equal(pick.model, "small");
  assert.equal(pick.savedPct, 90);
});

test("prompt versions compare each version's errors, speed and tokens", async () => {
  await ingest([
    trace("planner v1", "success", 1000, 400),
    trace("planner v1", "error", 3000, 0),
    trace("planner v2", "success", 600, 200),
    trace("planner v2", "success", 700, 200),
    trace(null, "success", 500, 100),
    trace("planner v1", "success", 900, 400, 40 * 86_400_000), // too old for 30d
  ]);
  const { status, body } = await call("GET", "/v1/projects/career-os/prompt-versions?range=30d", undefined, viewerCookie);
  assert.equal(status, 200);
  const v1 = body.versions.find((v) => v.version === "planner v1");
  const v2 = body.versions.find((v) => v.version === "planner v2");
  assert.equal(v1.calls, 2);
  assert.equal(v1.errorRate, 0.5);
  assert.equal(v2.calls, 2);
  assert.equal(v2.errorRate, 0);
  assert.equal(v2.avgTokensIn, 200);
  assert.ok(v2.costPerCall > 0);
  assert.ok(body.versions.some((v) => v.version === null));
  assert.equal((await call("GET", "/v1/projects/career-os/prompt-versions?range=1y")).status, 400);
});

test("the Lab says it's not set up without a Gemini key", async () => {
  config.lab.apiKey = "";
  const info = await call("GET", "/v1/projects/career-os/lab");
  assert.equal(info.body.enabled, false);
  const run = await call("POST", "/v1/projects/career-os/lab", { prompt: "hello" });
  assert.equal(run.status, 503);
  assert.equal(run.body.error.code, "lab_not_configured");
});

const LONG = "Could you please kindly tell me, if you would, what are the steps I should take to learn SQL? Thank you so much, thanks!";

test("Lab without testing: token counts, a shorter prompt, a suggestion", async () => {
  config.lab.apiKey = "test-gemini-key";
  const { status, body } = await call("POST", "/v1/projects/career-os/lab", { prompt: LONG });
  assert.equal(status, 201);
  const r = body.run.result;
  assert.equal(r.tested, false);
  assert.deepEqual(r.models, config.lab.models);
  assert.equal(r.original.tokens[LITE], Math.ceil(LONG.length / 4));
  assert.equal(r.shorter.prompt, "List 3 steps to learn SQL. Under 50 words.");
  assert.ok(r.shorter.savedPct > 50);
  assert.equal(r.task.difficulty, "simple");
  assert.equal(r.pick.model, LITE); // simple job → cheapest model
  assert.equal(r.pick.estimated, true);
  assert.ok(r.tips.length > 0);
  assert.ok(!googleCalls.some((c) => c.method === "generateContent" && c.model !== config.lab.models.at(-1)), "only the helper model wrote");
});

test("Lab with testing: both prompts on every model, scored, cheapest good one picked", async () => {
  const { status, body } = await call("POST", "/v1/projects/career-os/lab", { prompt: LONG, test: true });
  assert.equal(status, 201);
  const r = body.run.result;
  assert.equal(r.results.length, 6); // 2 versions × 3 models
  assert.ok(r.results.every((x) => x.score != null));
  const top = r.results.find((x) => x.model === TOP);
  assert.equal(top.score, 4); // it rambled
  assert.notEqual(r.pick.model, TOP);
  assert.equal(r.pick.variant, "shorter"); // fewer tokens in, same score
  assert.equal(r.pick.model, LITE);

  // Saved, listed, and readable by a viewer.
  const list = await call("GET", "/v1/projects/career-os/lab", undefined, viewerCookie);
  assert.equal(list.body.runs.length, 2);
  assert.equal(list.body.usedToday, 2);
  const one = await call("GET", `/v1/projects/career-os/lab/${body.run.id}`, undefined, viewerCookie);
  assert.equal(one.body.run.result.results.length, 6);
});

test("Lab: a busy model is tried again, and a busy helper hands over to the next model", async () => {
  const { RETRY } = await import("../src/services/gemini.js");
  const keep = RETRY.waitMs;
  RETRY.waitMs = 5;
  try {
    // LITE is busy once, then answers: the retry hides the hiccup.
    busy[LITE] = 1;
    // The helper (TOP) stays busy: MID writes the shorter prompt and the scores instead.
    busy[TOP] = 100;
    const { status, body } = await call("POST", "/v1/projects/career-os/lab", { prompt: LONG, test: true });
    assert.equal(status, 201);
    const r = body.run.result;
    assert.equal(r.shorter.prompt, "List 3 steps to learn SQL. Under 50 words.");
    assert.ok(!r.rewriteError && !r.judgeError, "helper steps succeeded on the backup model");
    const lite = r.results.filter((x) => x.model === LITE);
    assert.ok(lite.every((x) => x.ok), "the retried model answered");
    const top = r.results.filter((x) => x.model === TOP);
    assert.ok(top.every((x) => !x.ok && /busy, error 503/.test(x.error)), "a model that stays busy says so plainly");
  } finally {
    RETRY.waitMs = keep;
    busy[LITE] = 0;
    busy[TOP] = 0;
  }
});

test("Lab: viewers can't run it, bad models are refused, daily limit", async () => {
  assert.equal((await call("POST", "/v1/projects/career-os/lab", { prompt: "x" }, viewerCookie)).status, 403);
  assert.equal((await call("POST", "/v1/projects/career-os/lab", { prompt: "x", models: ["gpt-9"] })).status, 400);
  assert.equal((await call("POST", "/v1/projects/career-os/lab", { prompt: "" })).status, 400);
  const keep = config.limits.labRunsPerDay;
  config.limits.labRunsPerDay = 2;
  const res = await call("POST", "/v1/projects/career-os/lab", { prompt: "x" });
  assert.equal(res.status, 429);
  config.limits.labRunsPerDay = keep;
});

const EVAL = {
  name: "Roadmap JSON",
  variants: [
    { label: "v1", template: "Give steps for: {{input}}" },
    { label: "v2", template: "JSON steps for {{input}}" },
  ],
  cases: [{ input: "learn SQL" }, { input: "learn React" }],
  checks: [
    { type: "json" },
    { type: "contains", value: "steps" },
    { type: "max_words", value: 30 },
    { type: "judge", value: "Gives practical steps" },
  ],
};

test("Groq is asked first to shorten and score; any Groq failure goes to Gemini", async () => {
  const asked = [];
  let groqReply = null; // null = answer properly, a number = fail with that status
  const groq = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw);
      asked.push({ auth: req.headers.authorization, url: req.url, body });
      const send = (status, obj) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(obj));
      if (groqReply) return send(groqReply, { error: { message: "no" } });
      const schema = body.response_format?.json_schema?.schema;
      const text = body.messages[0].content;
      const content = schema?.properties?.shorter_prompt
        ? JSON.stringify({ task: "plan", difficulty: "medium", answer_length: "short", shorter_prompt: "Groq: SQL steps.", changes: [] })
        : schema?.properties?.scores
          ? JSON.stringify({ scores: [...text.matchAll(/<<<ANSWER (\w)\n/g)].map(([, id]) => ({ id, score: 9, reason: "groq" })) })
          : "Groq answer";
      send(200, { choices: [{ message: { content } }], usage: { prompt_tokens: 20, completion_tokens: 10 } });
    });
  });
  await new Promise((r) => groq.listen(0, "127.0.0.1", r));
  const keep = { ...config.lab.groq };
  Object.assign(config.lab.groq, { apiKey: "test-groq-key", endpoint: `http://127.0.0.1:${groq.address().port}` });
  const GPT = config.lab.groq.model;
  try {
    const info = (await call("GET", "/v1/projects/career-os/lab")).body;
    assert.deepEqual(info.models, [LITE, GPT, MID, TOP]);
    assert.equal(info.helperModel, GPT);

    // Groq works: it writes the shorter prompt and the scores; Gemini isn't asked for either.
    let r = (await call("POST", "/v1/projects/career-os/lab", { prompt: LONG, test: true })).body.run.result;
    assert.equal(r.shorter.prompt, "Groq: SQL steps.");
    assert.ok(r.results.every((x) => x.ok && x.scoreReason === "groq"));
    const own = r.results.find((x) => x.model === GPT && x.variant === "original");
    assert.equal(own.text, "Groq answer");
    assert.ok(Math.abs(own.costUsd - costUsd(GPT, 20, 10)) < 1e-12);
    const helper = asked.find((a) => a.body.response_format);
    assert.equal(helper.auth, "Bearer test-groq-key");
    assert.equal(helper.url, "/chat/completions");
    const { strict, schema } = helper.body.response_format.json_schema;
    assert.equal(strict, true);
    assert.equal(schema.type, "object");
    assert.equal(schema.additionalProperties, false);
    assert.equal(schema.properties.changes.items.type, "string");

    // Groq fails, whatever the reason: Gemini does the same job.
    for (const status of [400, 401, 413, 429, 503]) {
      groqReply = status;
      r = (await call("POST", "/v1/projects/career-os/lab", { prompt: LONG })).body.run.result;
      assert.equal(r.rewriteError, null, `status ${status}`);
      assert.equal(r.shorter.prompt, "List 3 steps to learn SQL. Under 50 words.");
    }

    // Only a Groq key: the Lab still works.
    groqReply = null;
    config.lab.apiKey = "";
    const only = (await call("GET", "/v1/projects/career-os/lab")).body;
    assert.equal(only.enabled, true);
    assert.deepEqual(only.models, [GPT]);
  } finally {
    config.lab.apiKey = "test-gemini-key";
    Object.assign(config.lab.groq, keep);
    groq.close();
  }
});

test("evals: rules are checked when saving", async () => {
  const noInput = await call("POST", "/v1/projects/career-os/evals", { ...EVAL, variants: [{ label: "v1", template: "no placeholder" }] });
  assert.equal(noInput.status, 400);
  assert.match(noInput.body.error.message, /\{\{input\}\}/);
  const tooMany = await call("POST", "/v1/projects/career-os/evals", { ...EVAL, cases: Array(9).fill({ input: "x" }) });
  assert.equal(tooMany.status, 400);
  const badCheck = await call("POST", "/v1/projects/career-os/evals", { ...EVAL, checks: [{ type: "regex", value: ".*" }] });
  assert.equal(badCheck.status, 400);
  assert.equal((await call("POST", "/v1/projects/career-os/evals", EVAL, viewerCookie)).status, 403);
});

test("evals: save, run on two models, see who passes", async () => {
  const created = await call("POST", "/v1/projects/career-os/evals", EVAL);
  assert.equal(created.status, 201);
  const id = created.body.set.id;

  const run = await call("POST", `/v1/projects/career-os/evals/${id}/run`, { models: [LITE, TOP] });
  assert.equal(run.status, 201);
  const { summary, results } = run.body.run;
  assert.equal(results.length, 8); // 2 versions × 2 inputs × 2 models
  const lite = summary.find((s) => s.model === LITE && s.variant === "v1");
  const top = summary.find((s) => s.model === TOP && s.variant === "v1");
  assert.equal(lite.passed, 2); // valid JSON, has "steps", short, judged 8
  assert.equal(top.passed, 0); // not JSON, judged 4
  const judged = results.find((r) => r.model === TOP).checks.find((c) => c.type === "judge");
  assert.equal(judged.score, 4);
  assert.equal(judged.pass, false);

  const list = await call("GET", "/v1/projects/career-os/evals", undefined, viewerCookie);
  assert.equal(list.body.sets[0].last_run_id, run.body.run.id);
  const detail = await call("GET", `/v1/projects/career-os/evals/${id}`);
  assert.equal(detail.body.runs.length, 1);
  const saved = await call("GET", `/v1/projects/career-os/eval-runs/${run.body.run.id}`);
  assert.equal(saved.body.run.results.length, 8);

  const renamed = await call("PUT", `/v1/projects/career-os/evals/${id}`, { ...EVAL, name: "Roadmap JSON v2" });
  assert.equal(renamed.body.set.name, "Roadmap JSON v2");
  assert.equal((await call("DELETE", `/v1/projects/career-os/evals/${id}`)).status, 204);
  assert.equal((await call("GET", `/v1/projects/career-os/eval-runs/${run.body.run.id}`)).status, 404);
  const actions = (await pg.sql`SELECT action FROM audit_log WHERE action LIKE 'eval.%' ORDER BY id`).rows.map((r) => r.action);
  assert.deepEqual(actions, ["eval.created", "eval.updated", "eval.deleted"]);
});

test("retention: only the owner changes it; the daily job deletes older traces", async () => {
  assert.equal((await call("PUT", "/v1/projects/career-os/retention", { days: 7 }, viewerCookie)).status, 403);
  assert.equal((await call("PUT", "/v1/projects/career-os/retention", { days: 14 })).status, 400);
  const saved = await call("PUT", "/v1/projects/career-os/retention", { days: 7 });
  assert.equal(saved.body.retention_days, 7);

  await ingest([trace("old", "success", 100, 1, 8 * 86_400_000), trace("new", "success", 100, 1, 60_000)]);
  const before = (await pg.sql`SELECT count(*)::int AS n FROM traces`).rows[0].n;

  const denied = await fetch(`${base}/cron/daily`, { headers: { authorization: "Bearer wrong" } });
  assert.equal(denied.status, 401);
  const res = await fetch(`${base}/cron/daily`, { headers: { authorization: "Bearer cron-test-secret" } });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.deleted.traces, 2); // the 8-day-old one and the 40-day-old one from earlier
  const after = (await pg.sql`SELECT count(*)::int AS n FROM traces`).rows[0].n;
  assert.equal(after, before - 2);
  assert.ok(!(await pg.sql`SELECT 1 FROM traces WHERE prompt_version = 'old'`).rows.length);
});
