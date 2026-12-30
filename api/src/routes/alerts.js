// Alerts, budget and notifications for one project.
//
//   GET    /v1/projects/:ref/alerts                  → rules, history, budget, webhook (masked)
//   POST   /v1/projects/:ref/alerts       {rule}     → new rule                       (member)
//   POST   /v1/projects/:ref/alerts/recommended      → add the usual rules           (member)
//   PATCH  /v1/projects/:ref/alerts/:ruleId {enabled} → turn a rule on/off           (member)
//   DELETE /v1/projects/:ref/alerts/:ruleId          → delete a rule                 (member)
//   POST   /v1/projects/:ref/alerts/check            → check everything right now    (member)
//   PUT    /v1/projects/:ref/budget       {budgetUsd} → set or clear the budget      (member)
//   PUT    /v1/projects/:ref/alert-email  {enabled}   → owner's email on or off     (owner)
//   PUT    /v1/projects/:ref/webhook      {url}       → set or clear Slack/Discord   (owner)
//   POST   /v1/projects/:ref/webhook/test             → send a test message          (owner)
//
//   GET    /cron/daily    (Vercel's daily scheduler, with the CRON_SECRET): alerts + retention cleanup
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { alertRuleBody, budgetBody, enabledBody, idParam, webhookBody } from "../lib/schemas.js";
import { RECOMMENDED_RULES } from "../lib/recommendedRules.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as alerts from "../models/alerts.js";
import * as investigations from "../models/investigations.js";
import * as audit from "../models/audit.js";
import * as overview from "../models/overview.js";
import { costUsd } from "../lib/pricing.js";
import { checkBudget, checkProject, checkWebhookUrl, maskWebhook, notify } from "../services/alerts.js";
import { mailReady } from "../lib/mail.js";
import { safeEqual } from "../lib/crypto.js";
import { myProject } from "./projects.js";
import { cleanup } from "../models/prompts.js";

export const alertsRouter = Router();
alertsRouter.use(requireUser, sameOrigin);

async function monthSpend(projectId, now = new Date()) {
  const from = new Date(`${now.toISOString().slice(0, 7)}-01T00:00:00Z`);
  const models = await overview.models(projectId, from, now);
  return models.reduce((s, m) => s + (costUsd(m.model, m.tokens_in, m.tokens_out) || 0), 0);
}

alertsRouter.get(
  "/projects/:ref/alerts",
  route(async (req, res) => {
    const project = await myProject(req);
    const [rules, events, s, spent, reports] = await Promise.all([
      alerts.listRules(project.id),
      alerts.listEvents(project.id),
      alerts.settings(project.id),
      monthSpend(project.id),
      investigations.forEvents(project.id).catch(() => []), // before migration 012 there are none
    ]);
    const reportOf = Object.fromEntries(reports.map((r) => [r.event_id, r.id]));
    res.json({
      rules,
      events: events.map((e) => ({ ...e, report_id: reportOf[e.id] ?? null })),
      budget: { usd: s.budget_usd, spentUsd: spent, month: new Date().toISOString().slice(0, 7) },
      webhook: { set: Boolean(s.webhook_url), display: maskWebhook(s.webhook_url) },
      // The address itself is shown only to the owner.
      email: { ready: mailReady() && Boolean(s.owner_email), on: s.alert_email, to: project.role === "owner" ? s.owner_email : null },
      limit: config.limits.alertRulesPerProject,
    });
  }),
);

alertsRouter.post(
  "/projects/:ref/alerts",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const body = validate(alertRuleBody, req.body);
    if ((await alerts.countRules(project.id)) >= config.limits.alertRulesPerProject) {
      throw new HttpError(409, "alert_limit", `A project can have ${config.limits.alertRulesPerProject} alert rules.`);
    }
    const rule = await alerts.createRule(project.id, req.user.id, body);
    await audit.record(project.id, req.user.id, "alert.created", { name: rule.name });
    res.status(201).json({ rule });
  }),
);

alertsRouter.post(
  "/projects/:ref/alerts/recommended",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const free = config.limits.alertRulesPerProject - (await alerts.countRules(project.id));
    if (free < RECOMMENDED_RULES.length) throw new HttpError(409, "alert_limit", `A project can have ${config.limits.alertRulesPerProject} alert rules.`);
    const added = await alerts.addRecommended(project.id, req.user.id);
    for (const name of added) await audit.record(project.id, req.user.id, "alert.created", { name });
    res.status(201).json({ added });
  }),
);

alertsRouter.patch(
  "/projects/:ref/alerts/:ruleId",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const { enabled } = validate(enabledBody, req.body);
    const rule = await alerts.setEnabled(project.id, validate(idParam, req.params.ruleId), enabled);
    if (!rule) throw new HttpError(404, "alert_not_found", "That alert rule does not exist.");
    await audit.record(project.id, req.user.id, enabled ? "alert.enabled" : "alert.disabled", { name: rule.name });
    res.json({ rule });
  }),
);

alertsRouter.delete(
  "/projects/:ref/alerts/:ruleId",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const rule = await alerts.deleteRule(project.id, validate(idParam, req.params.ruleId));
    if (!rule) throw new HttpError(404, "alert_not_found", "That alert rule does not exist.");
    await audit.record(project.id, req.user.id, "alert.deleted", { name: rule.name });
    res.status(204).end();
  }),
);

alertsRouter.post(
  "/projects/:ref/alerts/check",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    res.json(await checkProject(project, { force: true }));
  }),
);

alertsRouter.put(
  "/projects/:ref/budget",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const { budgetUsd } = validate(budgetBody, req.body);
    await alerts.setBudget(project.id, budgetUsd);
    await audit.record(project.id, req.user.id, budgetUsd ? "budget.set" : "budget.cleared", { usd: budgetUsd });
    await checkBudget(project); // warn straight away if you're already past it
    res.json({ budget: { usd: budgetUsd } });
  }),
);

alertsRouter.put(
  "/projects/:ref/alert-email",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { enabled } = validate(enabledBody, req.body);
    await alerts.setAlertEmail(project.id, enabled);
    await audit.record(project.id, req.user.id, enabled ? "alert_email.on" : "alert_email.off");
    res.json({ enabled });
  }),
);

alertsRouter.put(
  "/projects/:ref/webhook",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { url } = validate(webhookBody, req.body);
    if (url) {
      const problem = checkWebhookUrl(url);
      if (problem) throw new HttpError(400, "bad_webhook", problem);
    }
    await alerts.setWebhook(project.id, url || null);
    await audit.record(project.id, req.user.id, url ? "webhook.set" : "webhook.cleared", { where: maskWebhook(url) });
    res.json({ webhook: { set: Boolean(url), display: maskWebhook(url) } });
  }),
);

alertsRouter.post(
  "/projects/:ref/webhook/test",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { webhook_url } = await alerts.settings(project.id);
    if (!webhook_url) throw new HttpError(409, "no_webhook", "Save a webhook address first.");
    const title = `Test · Alerts for ${project.name} will arrive here.`;
    const sent = await notify(webhook_url, title);
    await alerts.addEvent(project.id, { kind: "test", title, delivered: sent.delivered, deliveryError: sent.error });
    if (!sent.delivered) throw new HttpError(502, "webhook_failed", `${sent.error}. Check the address in Slack or Discord.`);
    res.json({ delivered: true });
  }),
);

// ---- Daily check from Vercel ----
export const cronRouter = Router();

// /cron/daily: check every alert rule, then delete traces older than each
// project's retention. (/cron/alerts is the older name and does the same.)
async function daily(req, res) {
  const given = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!config.cronSecret) throw new HttpError(503, "cron_not_configured", "CRON_SECRET is not set.");
  if (!safeEqual(given, config.cronSecret)) throw new HttpError(401, "bad_cron_secret", "Wrong secret.");
  const projects = await alerts.projectsWithAlerts();
  let checked = 0;
  for (const { id } of projects) {
    const project = await alerts.projectForCheck(id);
    if (project) {
      await checkProject(project);
      checked++;
    }
  }
  const deleted = await cleanup();
  res.json({ checked, deleted });
}
cronRouter.get("/daily", route(daily));
cronRouter.get("/alerts", route(daily));
