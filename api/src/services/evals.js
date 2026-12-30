// Evals: run saved test inputs through one or two prompt versions on a few models,
// and check every answer against simple pass rules.
//
// Pass rules ("checks"):
//   contains      the answer includes this text (any case)
//   not_contains  the answer does NOT include this text
//   json          the answer is valid JSON (```json fences are allowed)
//   max_words     at most N words
//   min_words     at least N words
//   judge         the helper model scores it 7/10 or more on your rule, e.g. "is polite"
import { costUsd } from "../lib/pricing.js";
import { generate, stripFences } from "./gemini.js";
import { judge } from "./lab.js";

export const CHECK_TYPES = ["contains", "not_contains", "json", "max_words", "min_words", "judge"];
export const JUDGE_PASS = 7;

// The function keeps "$&" and friends in an input as plain text.
export const fill = (template, input) => template.replaceAll("{{input}}", () => input);
const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

export function runCheck(check, text) {
  const t = String(text);
  switch (check.type) {
    case "contains":
      return t.toLowerCase().includes(String(check.value).toLowerCase());
    case "not_contains":
      return !t.toLowerCase().includes(String(check.value).toLowerCase());
    case "json":
      try {
        JSON.parse(stripFences(t));
        return true;
      } catch {
        return false;
      }
    case "max_words":
      return wordCount(t) <= Number(check.value);
    case "min_words":
      return wordCount(t) >= Number(check.value);
    default:
      return null; // judge: decided separately
  }
}

// At most `limit` model calls at the same time, so the free tier isn't flooded.
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export async function runEval(set, models, options = {}) {
  const jobs = [];
  for (const v of set.variants)
    for (const [caseIndex, c] of set.cases.entries())
      for (const model of models) jobs.push({ variant: v.label, template: v.template, caseIndex, input: c.input, model });

  const outs = await pool(jobs, 4, (j) => generate(j.model, fill(j.template, j.input), options));

  const results = jobs.map((j, i) => {
    const o = outs[i];
    const checks = set.checks
      .filter((c) => c.type !== "judge")
      .map((c) => ({ type: c.type, value: c.value, pass: o.ok ? runCheck(c, o.text) : false }));
    return {
      key: `${i}`,
      variant: j.variant,
      model: j.model,
      caseIndex: j.caseIndex,
      ok: o.ok,
      error: o.error,
      text: o.text.slice(0, 4000),
      tokensIn: o.tokensIn,
      tokensOut: o.tokensOut,
      latencyMs: o.latencyMs,
      costUsd: o.ok ? costUsd(j.model, o.tokensIn || 0, o.tokensOut || 0) : null,
      checks,
    };
  });

  // "judge" rules: one grading call per test input, covering every answer to it.
  const judgeRules = set.checks.filter((c) => c.type === "judge");
  let judgeError = null;
  for (const rule of judgeRules) {
    for (const [caseIndex, c] of set.cases.entries()) {
      const answers = results.filter((r) => r.caseIndex === caseIndex && r.ok);
      let scores = {};
      try {
        scores = await judge(fill(set.variants[0].template, c.input), answers, String(rule.value));
      } catch (e) {
        judgeError = e.message;
      }
      for (const r of results.filter((r) => r.caseIndex === caseIndex)) {
        const s = scores[r.key];
        r.checks.push({ type: "judge", value: rule.value, pass: Boolean(s && s.score >= JUDGE_PASS), score: s?.score ?? null, reason: s?.reason ?? null });
      }
    }
  }

  for (const r of results) r.pass = r.ok && r.checks.every((c) => c.pass);

  // One summary row per (version, model).
  const summary = [];
  for (const v of set.variants)
    for (const model of models) {
      const rows = results.filter((r) => r.variant === v.label && r.model === model);
      const ok = rows.filter((r) => r.ok);
      const avg = (k) => (ok.length ? Math.round(ok.reduce((s, r) => s + (r[k] || 0), 0) / ok.length) : null);
      summary.push({
        variant: v.label,
        model,
        passed: rows.filter((r) => r.pass).length,
        total: rows.length,
        failedCalls: rows.length - ok.length,
        avgTokensIn: avg("tokensIn"),
        avgTokensOut: avg("tokensOut"),
        avgMs: avg("latencyMs"),
        costUsd: ok.reduce((s, r) => s + (r.costUsd || 0), 0),
      });
    }

  return { summary, results: results.map(({ key, ...r }) => r), judgeError };
}
