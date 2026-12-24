// tracewise-js — send every AI call to Tracewise.
//
//   import { createTracewise } from "tracewise-js";
//   const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });
//
//   const plan = await tw.trace("roadmap_draft", async (span) => {
//     span.setInput({ prompt });
//     for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
//       try {
//         return await span.attempt(model, () => callModel(model, prompt), { provider: "gemini" });
//       } catch (err) { /* try the next model */ }
//     }
//     throw new Error("All models failed");
//   });
//
// Rules this file follows:
//   1. Never slow down your app: traces are queued and sent in the background, in batches.
//   2. Never break your app: if Tracewise is down, traces are dropped, never thrown.
//   3. Never leak private data: emails, phone numbers and secrets are masked first.
import { redact } from "./redact.js";

export { redact } from "./redact.js";

const DEFAULTS = {
  endpoint: "https://tracewise-api-ten.vercel.app",
  flushIntervalMs: 2000, // send queued traces at least this often
  maxBatch: 50, // or as soon as this many are queued
  maxQueue: 1000, // beyond this, the oldest are dropped so memory never grows forever
  maxBatchBytes: 800_000, // stay under the server's 1 MB body limit
  timeoutMs: 5000, // give up on one send after this long
  retries: 2, // retry a failed send this many times
  redact: true,
  enabled: true,
  debug: false,
};

function classify(err) {
  const status = err?.status ?? err?.statusCode ?? err?.response?.status ?? null;
  const text = String(err?.message || "").toLowerCase();
  let code = "error";
  if (status === 429 || text.includes("rate limit") || text.includes("quota")) code = "rate_limit";
  else if (err?.name === "AbortError" || text.includes("timeout") || text.includes("timed out")) code = "timeout";
  else if (status >= 500) code = "server_error";
  else if (status === 401 || status === 403) code = "auth_error";
  else if (status >= 400) code = "bad_request";
  return { httpStatus: Number.isInteger(status) ? status : null, errorCode: code };
}

const now = () => (globalThis.performance ? performance.now() : Date.now());

export function createTracewise(options = {}) {
  // Options set to undefined (e.g. `endpoint: process.env.X || undefined`) keep the default.
  const cfg = { ...DEFAULTS };
  for (const [k, v] of Object.entries(options)) if (v !== undefined) cfg[k] = v;
  const endpoint = String(cfg.endpoint).replace(/\/$/, "");
  const enabled = cfg.enabled && Boolean(cfg.apiKey);
  const log = (...args) => cfg.debug && console.warn("[tracewise]", ...args);
  if (!enabled) log("disabled (no apiKey) — traces will not be sent");

  let queue = [];
  let timer = null;
  let sending = null;

  const clean = (v) => (cfg.redact ? redact(v) : v);

  function schedule() {
    if (timer || !enabled) return;
    timer = setTimeout(() => {
      timer = null;
      flush();
    }, cfg.flushIntervalMs);
    timer.unref?.(); // don't keep a Node process alive just for this
  }

  function enqueue(trace) {
    if (!enabled) return;
    queue.push(trace);
    if (queue.length > cfg.maxQueue) queue = queue.slice(-cfg.maxQueue);
    if (queue.length >= cfg.maxBatch) flush();
    else schedule();
  }

  async function post(batch) {
    for (let attempt = 0; attempt <= cfg.retries; attempt++) {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), cfg.timeoutMs);
      try {
        const res = await fetch(`${endpoint}/v1/ingest/traces`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({ traces: batch }),
          signal: controller.signal,
        });
        if (res.ok) return true;
        // 4xx (except 429) won't get better by retrying: bad key, bad data, over the limit.
        if (res.status !== 429 && res.status < 500) {
          log(`dropped ${batch.length} trace(s): HTTP ${res.status}`, await res.text().catch(() => ""));
          return false;
        }
      } catch (err) {
        log("send failed:", err.message);
      } finally {
        clearTimeout(t);
      }
      if (attempt < cfg.retries) await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
    log(`dropped ${batch.length} trace(s) after ${cfg.retries + 1} tries`);
    return false;
  }

  // Splits the queue into batches by count and size, and sends them one after another.
  async function sendAll() {
    while (queue.length) {
      const batch = [];
      let bytes = 0;
      while (queue.length && batch.length < 100) {
        const size = JSON.stringify(queue[0]).length;
        if (batch.length && bytes + size > cfg.maxBatchBytes) break;
        batch.push(queue.shift());
        bytes += size;
      }
      await post(batch);
    }
  }

  // Sends everything queued now. Await it at the end of a serverless request
  // (e.g. on Vercel) — the function may be frozen as soon as it responds.
  function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!enabled) return Promise.resolve();
    sending = (sending || Promise.resolve()).then(sendAll).catch((err) => log("flush error:", err.message));
    return sending;
  }

  async function trace(name, fn, opts = {}) {
    const startedAt = new Date();
    const t0 = now();
    const attempts = [];
    const data = {
      input: opts.input,
      output: undefined,
      tokensIn: null,
      tokensOut: null,
      promptVersion: opts.promptVersion ?? null,
      userRef: opts.userRef ?? null,
      tags: { ...(opts.tags || {}) },
    };

    const span = {
      setInput: (v) => void (data.input = v),
      setOutput: (v) => void (data.output = v),
      setTokens: (input, output) => void ((data.tokensIn = input ?? null), (data.tokensOut = output ?? null)),
      setPromptVersion: (v) => void (data.promptVersion = v),
      setUser: (v) => void (data.userRef = v),
      setTag: (k, v) => void (data.tags[k] = v),

      // Wrap ONE model call. Failures are recorded and re-thrown, so your own
      // fallback loop keeps working exactly as before.
      async attempt(model, call, { provider = "unknown", tokens } = {}) {
        const a0 = now();
        try {
          const result = await call();
          const usage = typeof tokens === "function" ? tokens(result) : null;
          attempts.push({
            provider,
            model,
            ok: true,
            httpStatus: 200,
            latencyMs: Math.round(now() - a0),
            tokensIn: usage?.input ?? null,
            tokensOut: usage?.output ?? null,
          });
          if (usage) span.setTokens(usage.input, usage.output);
          return result;
        } catch (err) {
          attempts.push({ provider, model, ok: false, latencyMs: Math.round(now() - a0), ...classify(err) });
          throw err;
        }
      },
    };

    const finish = (error) => {
      try {
        const okAttempt = [...attempts].reverse().find((a) => a.ok);
        const failedBefore = attempts.some((a) => !a.ok);
        const status = error ? "error" : failedBefore && okAttempt ? "fallback" : "success";
        enqueue({
          id: crypto.randomUUID(),
          name: String(name).slice(0, 120),
          status,
          startedAt: startedAt.toISOString(),
          latencyMs: Math.round(now() - t0),
          finalModel: okAttempt?.model ?? null,
          promptVersion: data.promptVersion,
          input: clean(data.input),
          output: error ? undefined : clean(data.output),
          error: error ? clean(String(error.message || error)).slice(0, 2000) : null,
          tokensIn: data.tokensIn,
          tokensOut: data.tokensOut,
          userRef: data.userRef,
          tags: data.tags,
          attempts: attempts.slice(0, 10),
        });
      } catch (err) {
        log("could not record trace:", err.message); // never let tracing break the caller
      }
    };

    try {
      const result = await fn(span);
      if (data.output === undefined) data.output = result;
      finish(null);
      return result;
    } catch (err) {
      finish(err);
      throw err; // the caller sees exactly the same error as without Tracewise
    }
  }

  return {
    trace,
    flush,
    shutdown: flush,
    get queued() {
      return queue.length;
    },
  };
}
