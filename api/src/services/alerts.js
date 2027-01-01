// Checks a project's alert rules and budget, and sends notifications.
//
// When does it run?
//   • after your app sends traces (at most once a minute per project — see claim_due_alert_rules)
//   • when someone clicks "Check now"
//   • once a day from Vercel's scheduler (GET /cron/alerts), so budgets are checked even on quiet days
//
// For each rule: measure the metric over its window → compare with the threshold →
// if it changed from ok to firing, find out why (investigator.js); on any change, save an
// event and post to the webhook.
import { config } from "../config.js";
import * as emails from "../lib/emails.js";
import { mailReady, sendMail } from "../lib/mail.js";
import * as alerts from "../models/alerts.js";
import * as overview from "../models/overview.js";
import { costUsd } from "../lib/pricing.js";
import { linkEvent } from "../models/investigations.js";
import { investigateAlert } from "./investigator.js";

export const METRICS = {
  error_rate: { label: "Error rate", unit: "%" },
  fallback_rate: { label: "Fallback rate", unit: "%" },
  p95_ms: { label: "Slow-call time (p95)", unit: "ms" },
  calls: { label: "Calls", unit: "" },
  cost_usd: { label: "Cost", unit: "$" },
};

export function formatValue(metric, v) {
  if (v == null) return "—";
  if (metric === "error_rate" || metric === "fallback_rate") return `${Math.round(v * 10) / 10}%`;
  if (metric === "p95_ms") return v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;
  if (metric === "cost_usd") return `$${Number(v).toFixed(2)}`;
  return String(Math.round(v));
}

// ---- Webhooks ----

// Only Slack and Discord webhook addresses are allowed. Without this rule, someone
// could make our server send requests to any address (that attack is called SSRF).
export function checkWebhookUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "That isn't a web address.";
  }
  const { allowedHosts, allowHttp } = config.webhooks;
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) return "The address must start with https://";
  if (!allowedHosts.includes(url.hostname)) return "Use a Slack (hooks.slack.com) or Discord (discord.com) webhook address.";
  if (url.hostname.includes("discord") && !url.pathname.startsWith("/api/webhooks/")) return "That isn't a Discord webhook address.";
  return null;
}

// Shows "hooks.slack.com/…/x7Qa" instead of the whole secret address.
export function maskWebhook(raw) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return `${url.hostname}/…/${url.pathname.slice(-4)}`;
  } catch {
    return "saved";
  }
}

// Posts one message. Slack wants { text }, Discord wants { content }.
// Never throws: returns { delivered, error } so a broken webhook can't break the check.
// Titles start with a label like "Firing · …". Slack and Discord show it in bold
// (Slack uses *bold*, Discord **bold**), so no emoji is needed.
export async function notify(webhookUrl, text) {
  if (!webhookUrl) return { delivered: false, error: "No webhook set" };
  const discord = new URL(webhookUrl).hostname.includes("discord");
  const bold = discord ? "**" : "*";
  const styled = text.replace(/^([A-Z][\w %]{1,30}) · /, `${bold}$1${bold} · `);
  const body = discord ? { content: styled } : { text: styled };
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      redirect: "error", // a webhook that redirects elsewhere is refused
    });
    return res.ok ? { delivered: true } : { delivered: false, error: `Webhook answered ${res.status}` };
  } catch (err) {
    return { delivered: false, error: err.name === "TimeoutError" ? "Webhook timed out" : "Couldn't reach the webhook" };
  }
}

// Sends one alert everywhere the project wants it: Slack or Discord, and the owner's email.
// Counts as delivered when at least one arrived. `report` is what the Investigator found.
async function deliver(settings, project, title, report = null) {
  const page = report ? link(project.slug, `investigator/${report.id}`) : link(project.slug);
  const cause = report ? `Likely reason: ${report.verdict.title}` : null;
  const jobs = [];
  if (settings.webhook_url) jobs.push(notify(settings.webhook_url, [title, cause, `${project.name} · ${page}`].filter(Boolean).join("\n")));
  if (settings.alert_email && settings.owner_email && mailReady()) {
    jobs.push(
      sendMail(emails.alert({ to: settings.owner_email, project: project.name, title, page, cause }))
        .then(() => ({ delivered: true }), (err) => (console.error("Alert email failed:", err.message), { delivered: false, error: "Email could not be sent" })),
    );
  }
  if (!jobs.length) return { delivered: false, error: "No webhook set" };
  const results = await Promise.all(jobs);
  return results.find((r) => r.delivered) ?? results[0];
}

// ---- Measuring ----

async function measure(projectId, metric, windowMinutes, now) {
  const from = new Date(now.getTime() - windowMinutes * 60_000);
  if (metric === "cost_usd") {
    const models = await overview.models(projectId, from, now);
    const calls = models.reduce((n, m) => n + m.calls, 0);
    return { calls, value: models.reduce((s, m) => s + (costUsd(m.model, m.tokens_in, m.tokens_out) || 0), 0) };
  }
  const s = await overview.summary(projectId, from, now);
  const pct = (part) => (s.calls ? (part / s.calls) * 100 : 0);
  const value = { error_rate: pct(s.errors), fallback_rate: pct(s.fallbacks), p95_ms: s.p95_ms, calls: s.calls }[metric];
  return { calls: s.calls, value };
}

const windowName = (m) => (m === 15 ? "15 min" : m === 60 ? "1 hour" : "24 hours");
const link = (slug, page = "alerts") => `${config.webUrl}/${slug}/${page}`;

// ---- Checking ----

export async function checkRules(project, { force = false, now = new Date() } = {}) {
  const rules = await alerts.claimDueRules(project.id, force);
  if (!rules.length) return [];
  const settings = await alerts.settings(project.id);
  const changes = [];

  for (const rule of rules) {
    const { calls, value } = await measure(project.id, rule.metric, rule.window_minutes, now);
    // Rules about rates or latency need enough calls to mean something.
    // "Calls" and "cost" rules don't: 0 calls is a real answer for them.
    const needsData = !["calls", "cost_usd"].includes(rule.metric);
    if (needsData && calls < rule.min_calls) {
      await alerts.saveResult(rule.id, rule.status, value, false); // keep the current state
      continue;
    }
    const breached = value > rule.threshold;
    const next = breached ? "firing" : "ok";
    await alerts.saveResult(rule.id, next, value, breached && rule.status !== "firing");
    if (next === rule.status) continue;

    const label = METRICS[rule.metric].label;
    const title =
      next === "firing"
        ? `Firing · ${rule.name}: ${label} is ${formatValue(rule.metric, value)} over the last ${windowName(rule.window_minutes)} (limit ${formatValue(rule.metric, rule.threshold)})`
        : `Resolved · ${rule.name}. ${label} is back to ${formatValue(rule.metric, value)}`;
    const report = next === "firing" ? await investigateAlert(project, rule, now) : null;
    const sent = await deliver(settings, project, title, report);
    const event = await alerts.addEvent(project.id, {
      ruleId: rule.id,
      kind: next === "firing" ? "fired" : "resolved",
      title,
      value,
      threshold: rule.threshold,
      delivered: sent.delivered,
      deliveryError: sent.error,
    });
    if (report) await linkEvent(report.id, event.id);
    changes.push({ rule: rule.name, status: next });
  }
  return changes;
}

// Monthly budget: warn once at 80% and once at 100%, then start again next month.
export async function checkBudget(project, { now = new Date() } = {}) {
  const s = await alerts.settings(project.id);
  if (!s.budget_usd) return null;
  const month = now.toISOString().slice(0, 7); // "2026-12" (UTC month)
  const from = new Date(`${month}-01T00:00:00Z`);
  const models = await overview.models(project.id, from, now);
  const spent = models.reduce((sum, m) => sum + (costUsd(m.model, m.tokens_in, m.tokens_out) || 0), 0);
  const pct = (spent / s.budget_usd) * 100;
  const level = pct >= 100 ? 100 : pct >= 80 ? 80 : 0;

  if (s.budget_month !== month && level === 0) await alerts.resetBudgetMonth(project.id, month);
  const alreadySent = s.budget_month === month ? s.budget_level : 0;
  if (level > alreadySent && (await alerts.raiseBudgetLevel(project.id, month, level))) {
    const title =
      level === 100
        ? `Budget used up · ${project.name} has used its whole monthly budget: $${spent.toFixed(2)} of $${s.budget_usd.toFixed(2)}`
        : `Budget ${level}% · ${project.name} has used ${Math.floor(pct)}% of its monthly budget: $${spent.toFixed(2)} of $${s.budget_usd.toFixed(2)}`;
    const sent = await deliver(s, project, title);
    await alerts.addEvent(project.id, {
      kind: level === 100 ? "budget_100" : "budget_80",
      title,
      value: spent,
      threshold: s.budget_usd,
      delivered: sent.delivered,
      deliveryError: sent.error,
    });
  }
  return { spent, budget: s.budget_usd, pct };
}

// Everything for one project. Never throws: alerts must not break ingest.
export async function checkProject(project, options = {}) {
  try {
    const changes = await checkRules(project, options);
    const budget = await checkBudget(project, options);
    return { changes, budget };
  } catch (err) {
    console.error(`Alert check failed for project ${project.id}:`, err.message);
    return { changes: [], budget: null, error: true };
  }
}
