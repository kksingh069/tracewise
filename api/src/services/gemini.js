// The Lab's and evals' AI calls. Gemini is called here with plain fetch;
// the Groq model goes through services/groq.js.
//
//   generate(model, text, opts) → { ok, text, tokensIn, tokensOut, latencyMs, error }
//   countTokens(model, text)    → number, or null if Google didn't answer
//   generateJson(text, schema) → the parsed object (throws if it isn't JSON)
//
// Every call has a time limit, and errors come back as { ok: false, error }
// instead of throwing, so one failed model never breaks a whole comparison.
import { config } from "../config.js";
import { askGroq, groqEnabled, isGroq } from "./groq.js";

export const labEnabled = () => groqEnabled() || Boolean(config.lab.apiKey);

// The models people can compare, cheapest first. Only ones this server has a key for.
export function offeredModels() {
  const gemini = config.lab.models;
  if (!groqEnabled()) return gemini;
  if (!config.lab.apiKey) return [config.lab.groq.model];
  return [...gemini.slice(0, 1), config.lab.groq.model, ...gemini.slice(1)];
}

// Who shortens prompts and scores answers, in the order they are tried:
// LAB_HELPER_MODEL if set, then Groq, then Gemini from the strongest down.
export function helperChain() {
  const gemini = [...config.lab.models].reverse();
  const all = [config.lab.helperModel, config.lab.groq.model, ...gemini].filter(Boolean);
  const usable = all.filter((m) => (isGroq(m) ? groqEnabled() : Boolean(config.lab.apiKey)));
  return [...new Set(usable.length ? usable : gemini)];
}
export const helperModel = () => helperChain()[0];

async function post(model, method, body) {
  const url = `${config.lab.endpoint}/models/${encodeURIComponent(model)}:${method}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": config.lab.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.lab.timeoutMs),
    redirect: "error",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(readableError(res.status, data));
    err.status = res.status;
    throw err;
  }
  return data;
}

// Google's errors can be long; keep a short, useful message.
function readableError(status, data) {
  if (status === 429) return "Rate limited by Google (free tier). Try again in a minute.";
  if (status === 404) return "Google doesn't know this model name.";
  if (status === 400 || status === 403) return (data?.error?.message || `Google said ${status}`).slice(0, 200);
  if (status >= 500) return `Google's model was busy, error ${status}`;
  return `Google returned ${status}`;
}

const userText = (text) => [{ role: "user", parts: [{ text }] }];

// Google sometimes answers 500/502/503/504 when a model is busy for a moment.
// Those are worth trying again; a wrong key, a bad prompt or a free-tier limit are not.
const BUSY = new Set([500, 502, 503, 504]);
export const RETRY = { attempts: 3, waitMs: 1200, budgetMs: 25_000 }; // tests shorten waitMs
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function generate(model, text, { attempts = RETRY.attempts, ...opts } = {}) {
  const started = Date.now();
  let result;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    result = await generateOnce(model, text, opts);
    const worthRetrying = BUSY.has(result.status) && Date.now() - started < RETRY.budgetMs;
    if (result.ok || !worthRetrying || attempt === attempts) break;
    await sleep(RETRY.waitMs * attempt);
  }
  return { ...result, latencyMs: Date.now() - started };
}

async function generateOnce(model, text, { maxOutputTokens = 2048, json = null } = {}) {
  const started = Date.now();
  try {
    if (isGroq(model)) {
      const a = await askGroq(model, text, { maxOutputTokens, json });
      return { ok: a.text.length > 0, ...a, latencyMs: Date.now() - started, error: a.text ? null : "Empty answer" };
    }
    const data = await post(model, "generateContent", {
      contents: userText(text),
      generationConfig: {
        maxOutputTokens,
        ...(json ? { responseMimeType: "application/json", responseSchema: json } : {}),
      },
    });
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const answer = parts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    const u = data?.usageMetadata || {};
    const blocked = data?.promptFeedback?.blockReason;
    return {
      ok: !blocked && answer.length > 0,
      text: answer,
      // "Thinking" tokens are billed like answer tokens, so they count as output.
      tokensIn: u.promptTokenCount ?? null,
      tokensOut: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
      latencyMs: Date.now() - started,
      error: blocked ? `Blocked by Google's safety filter (${blocked})` : answer ? null : "Empty answer",
    };
  } catch (e) {
    return {
      ok: false,
      text: "",
      tokensIn: null,
      tokensOut: null,
      latencyMs: Date.now() - started,
      status: e.status ?? null,
      error: e.name === "TimeoutError" ? "Took too long (over 40 s)" : e.message,
    };
  }
}

// Groq has no token counter, so its count is null here and gets estimated.
export async function countTokens(model, text) {
  if (isGroq(model)) return null;
  try {
    const data = await post(model, "countTokens", { contents: userText(text) });
    return Number.isFinite(data?.totalTokens) ? data.totalTokens : null;
  } catch {
    return null;
  }
}

// For our own helper calls (rewrite, judge): ask for JSON and parse it.
// Goes down helperChain(): Groq first, then the Gemini models, so one busy
// model doesn't cost you the shorter prompt or the scores.
export async function generateJson(text, schema, maxOutputTokens = 4096) {
  let lastError = "No answer";
  for (const m of helperChain()) {
    // Groq gets one try: Gemini is right behind it, so waiting to retry is slower.
    const r = await generate(m, text, { maxOutputTokens, json: schema, ...(isGroq(m) ? { attempts: 1 } : {}) });
    if (r.ok) {
      try {
        return { data: JSON.parse(stripFences(r.text)), usage: r, model: m };
      } catch {
        lastError = "The helper model didn't return valid JSON";
        continue;
      }
    }
    lastError = r.error || "No answer";
    // Any Groq failure goes on to Gemini. Between Gemini models (same key), only a
    // busy model, a rate limit or a timeout is worth handing to the next one.
    if (!isGroq(m) && !(BUSY.has(r.status) || r.status === 429 || /too long/.test(lastError))) break;
  }
  throw new Error(lastError);
}

export const stripFences = (s) =>
  String(s)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

// Rough count when Google can't be asked: about 4 characters per token in English.
export const estimateTokens = (text) => Math.max(1, Math.round(String(text).length / 4));
