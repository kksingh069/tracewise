// The Investigator: "something is wrong" → what broke, since when, for whom, and whose fault it is.
//
// It runs by itself when an alert fires, and when someone presses "Investigate".
// Only this project's own numbers are read (models/investigations.js) and the answer comes
// from plain rules (verdict.js). No AI, no cost, and nothing leaves the database.
import * as investigations from "../models/investigations.js";
import { decide } from "./verdict.js";

const DAY = 86_400_000;
const KINDS = ["feature", "version", "model", "user"];

export async function investigate(projectId, { metric, windowMinutes, threshold = null, userId = null, now = new Date() }) {
  const to = now;
  const from = new Date(to.getTime() - windowMinutes * 60_000);
  const before = new Date(from.getTime() - 7 * DAY);
  // "Slow" is the alert's own limit, or 5 seconds.
  const slowMs = metric === "p95_ms" ? Math.round(threshold ?? 5000) : 0;
  const p = { metric, slowMs, before, from, to };

  const [totals, groups, failures, models, examples, timeline] = await Promise.all([
    investigations.totals(projectId, p),
    investigations.groups(projectId, p),
    investigations.failures(projectId, p),
    investigations.modelHealth(projectId, p),
    investigations.examples(projectId, p),
    investigations.timeline(projectId, p),
  ]);

  const facts = {
    slowMs,
    windowMinutes,
    windowsBefore: (7 * DAY) / (windowMinutes * 60_000),
    totals,
    groups: Object.fromEntries(KINDS.map((k) => [k, groups.filter((g) => g.kind === k).slice(0, 5).map(({ kind: _k, ...g }) => g)])),
    failures,
    models,
    examples,
    timeline: Array.from({ length: 24 }, (_, i) => timeline.find((x) => x.slot === i) || { slot: i, calls: 0, bad: 0 }),
  };
  const verdict = decide(metric, facts);
  const saved = await investigations.add(projectId, userId, { metric, from, to, verdict, facts });
  return { id: saved.id, verdict };
}

// For a firing alert. Never throws: a failed report must not stop the alert itself.
export async function investigateAlert(project, rule, now) {
  try {
    return await investigate(project.id, { metric: rule.metric, windowMinutes: rule.window_minutes, threshold: rule.threshold, now });
  } catch (err) {
    console.error(`Investigation failed for project ${project.id}:`, err.message);
    return null;
  }
}
