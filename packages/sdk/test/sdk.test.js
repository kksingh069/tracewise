// SDK tests against a tiny fake Tracewise server.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createTracewise, redact } from "../src/index.js";

let server, endpoint, received, replyStatus;

before(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({ auth: req.headers.authorization, body: JSON.parse(body) });
      res.writeHead(replyStatus).end("{}");
    });
  });
  await new Promise((r) => server.listen(0, r));
  endpoint = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  received = [];
  replyStatus = 202;
});

const client = (opts = {}) => createTracewise({ apiKey: "tw_live_test", endpoint, flushIntervalMs: 50, ...opts });
const httpError = (status, message) => Object.assign(new Error(message), { status });

test("a fallback is recorded as two attempts and status 'fallback'", async () => {
  const tw = client();
  const result = await tw.trace("roadmap_draft", async (span) => {
    for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
      try {
        return await span.attempt(model, async () => {
          if (model === "gemini-3.8-flash") throw httpError(429, "quota exceeded");
          return { plan: "ok" };
        }, { provider: "gemini", tokens: () => ({ input: 10, output: 5 }) });
      } catch {}
    }
  });
  assert.deepEqual(result, { plan: "ok" }, "your code gets the same result");
  await tw.flush();

  const [sent] = received[0].body.traces;
  assert.equal(received[0].auth, "Bearer tw_live_test");
  assert.equal(sent.status, "fallback");
  assert.equal(sent.finalModel, "gemini-3.7-flash");
  assert.equal(sent.attempts[0].errorCode, "rate_limit");
  assert.equal(sent.attempts[0].httpStatus, 429);
  assert.equal(sent.attempts[1].ok, true);
  assert.equal(sent.tokensIn, 10);
  assert.deepEqual(sent.output, { plan: "ok" }, "the return value becomes the output");
});

test("an error is re-thrown unchanged and recorded as 'error'", async () => {
  const tw = client();
  const boom = new Error("All models failed");
  await assert.rejects(tw.trace("code_audit", async () => { throw boom; }), (e) => e === boom);
  await tw.flush();
  assert.equal(received[0].body.traces[0].status, "error");
  assert.equal(received[0].body.traces[0].error, "All models failed");
});

test("emails, phone numbers and keys are masked before sending", async () => {
  const tw = client();
  await tw.trace("x", async (span) => {
    span.setInput({ user: "Mail me at krishna@example.com or +91 98765 43210, key AIzaSyA1234567890abcdefghijklmnopqrstu", apiKey: "abc" });
  });
  await tw.flush();
  const input = received[0].body.traces[0].input;
  assert.equal(input.user, "Mail me at [email] or [phone], key [secret]");
  assert.equal(input.apiKey, "[secret]");
});

test("redact leaves normal text alone", () => {
  assert.equal(redact("Learn React in 14 days, 6 hours per week"), "Learn React in 14 days, 6 hours per week");
  assert.equal(redact("version 2024-12-23"), "version 2024-12-23");
});

test("traces are batched: 3 calls → 1 request", async () => {
  const tw = client({ flushIntervalMs: 10_000 });
  for (let i = 0; i < 3; i++) await tw.trace(`t${i}`, async () => i);
  assert.equal(received.length, 0, "nothing sent yet");
  await tw.flush();
  assert.equal(received.length, 1);
  assert.equal(received[0].body.traces.length, 3);
});

test("if Tracewise is down, your app is unaffected", async () => {
  const tw = createTracewise({ apiKey: "k", endpoint: "http://127.0.0.1:1", retries: 0, timeoutMs: 300 });
  const value = await tw.trace("x", async () => 42);
  assert.equal(value, 42);
  await tw.flush(); // must not throw
});

test("a 400 is not retried; a 503 is", async () => {
  replyStatus = 400;
  const tw = client({ retries: 2 });
  await tw.trace("x", async () => 1);
  await tw.flush();
  assert.equal(received.length, 1, "400 → sent once, dropped");

  received = [];
  replyStatus = 503;
  await tw.trace("y", async () => 1);
  await tw.flush();
  assert.equal(received.length, 3, "503 → 1 try + 2 retries");
});

test("without an API key the SDK does nothing (but your code still runs)", async () => {
  const tw = createTracewise({ endpoint });
  assert.equal(await tw.trace("x", async () => "ran"), "ran");
  await tw.flush();
  assert.equal(received.length, 0);
});

test("phone masking: real numbers yes, dates and small numbers no", () => {
  assert.equal(redact("call 9876543210"), "call [phone]");
  assert.equal(redact("call (555) 123-4567"), "call [phone]");
  assert.equal(redact("on 2026-12-23 at 10:30"), "on 2026-12-23 at 10:30");
  assert.equal(redact("costs 1,284 calls"), "costs 1,284 calls");
});

test("options set to undefined keep their defaults (e.g. endpoint: process.env.X || undefined)", async () => {
  const realFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return new Response("{}", { status: 202 });
  };
  try {
    const tw = createTracewise({ apiKey: "tw_live_test", endpoint: undefined, retries: undefined });
    await tw.trace("t", async () => "ok");
    await tw.flush();
    assert.deepEqual(urls, ["https://tracewise-api-ten.vercel.app/v1/ingest/traces"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
