// Builds the whole Overview dashboard for one project in one go.
//
// For "7d" it looks at the last 7 days, and ALSO the 7 days before that,
// so the cards can say "+12% vs previous 7 days".
import * as overview from "../models/overview.js";
import { costUsd } from "../lib/pricing.js";
import { PRICES_UPDATED } from "../lib/prices.js";
import { RANGES } from "../lib/schemas.js";

const rate = (part, whole) => (whole ? part / whole : 0);

// Percent change from before → now. null when there was nothing before.
const change = (now, before) => (before ? (now - before) / before : null);

export async function buildOverview(projectId, { range, tz }, now = new Date()) {
  const { ms, step } = RANGES[range];
  const to = now;
  const from = new Date(to.getTime() - ms);
  const prevFrom = new Date(from.getTime() - ms);

  // Independent reads, all run at the same time.
  const [cur, prev, timeline, models, failures, slowest, endpoints, prevEndpoints, recent] = await Promise.all([
    overview.summary(projectId, from, to),
    overview.summary(projectId, prevFrom, from),
    overview.timeline(projectId, from, to, step, tz),
    overview.models(projectId, from, to),
    overview.failures(projectId, from, to),
    overview.slowest(projectId, from, to),
    overview.endpoints(projectId, from, to),
    overview.endpoints(projectId, prevFrom, from),
    overview.recent(projectId),
  ]);
  const before = new Map(prevEndpoints.map((e) => [e.name, e.calls]));

  const modelRows = models.map((m) => ({
    model: m.model,
    calls: m.calls,
    avgMs: m.avg_ms,
    tokensIn: Number(m.tokens_in),
    tokensOut: Number(m.tokens_out),
    costUsd: costUsd(m.model, m.tokens_in, m.tokens_out), // null = no price known
  }));
  const totalCost = modelRows.reduce((s, m) => s + (m.costUsd || 0), 0);

  return {
    range,
    step,
    pricesUpdated: PRICES_UPDATED,
    from: from.toISOString(),
    to: to.toISOString(),
    summary: {
      calls: cur.calls,
      successes: cur.successes,
      fallbacks: cur.fallbacks,
      errors: cur.errors,
      errorRate: rate(cur.errors, cur.calls),
      fallbackRate: rate(cur.fallbacks, cur.calls),
      avgMs: cur.avg_ms,
      p95Ms: cur.p95_ms,
      tokensIn: Number(cur.tokens_in),
      tokensOut: Number(cur.tokens_out),
      costUsd: totalCost,
      // How each number moved compared with the period before.
      change: {
        calls: change(cur.calls, prev.calls),
        errorRate: prev.calls ? rate(cur.errors, cur.calls) - rate(prev.errors, prev.calls) : null,
        p95Ms: change(cur.p95_ms, prev.p95_ms),
      },
    },
    timeline: timeline.map((t) => ({
      at: new Date(t.bucket).toISOString(),
      calls: t.calls,
      fallbacks: t.fallbacks,
      errors: t.errors,
      p95Ms: t.p95_ms,
    })),
    models: modelRows,
    failures: failures.map((f) => ({ model: f.model, errorCode: f.error_code, failures: f.failures, wastedMs: Number(f.wasted_ms) })),
    endpoints: endpoints.map((e) => ({
      name: e.name,
      calls: e.calls,
      errors: e.errors,
      fallbacks: e.fallbacks,
      p95Ms: e.p95_ms,
      change: change(e.calls, before.get(e.name) || 0),
    })),
    slowest,
    recent,
  };
}
