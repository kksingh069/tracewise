// Phase 9: prompt versions, the Prompt Lab, evals and retention.
//
//   GET    /v1/projects/:ref/prompt-versions?range=30d → each feature's prompt versions, compared
//
//   GET    /v1/projects/:ref/lab                       → is the Lab set up, models, today's use, history
//   POST   /v1/projects/:ref/lab   {prompt, test, models} → count, shorten, (test) and pick  (member)
//   GET    /v1/projects/:ref/lab/:runId                → one saved Lab run, with every answer
//
//   GET    /v1/projects/:ref/evals                     → saved evals with their last result
//   POST   /v1/projects/:ref/evals         {eval}      → new eval                           (member)
//   GET    /v1/projects/:ref/evals/:setId              → one eval and its recent runs
//   PUT    /v1/projects/:ref/evals/:setId  {eval}      → change it                          (member)
//   DELETE /v1/projects/:ref/evals/:setId              → delete it and its runs             (member)
//   POST   /v1/projects/:ref/evals/:setId/run {models} → run it now                         (member)
//   GET    /v1/projects/:ref/eval-runs/:runId          → one run, with every answer
//
//   PUT    /v1/projects/:ref/retention     {days}      → keep traces 7, 30 or 90 days       (owner)
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { costUsd } from "../lib/pricing.js";
import { evalRunBody, evalSetBody, idParam, labBody, retentionBody, versionsQuery } from "../lib/schemas.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as audit from "../models/audit.js";
import * as prompts from "../models/prompts.js";
import { labEnabled, helperModel, offeredModels } from "../services/gemini.js";
import { analyze } from "../services/lab.js";
import { CHECK_TYPES, runEval } from "../services/evals.js";
import { myProject } from "./projects.js";

export const promptsRouter = Router();
promptsRouter.use(requireUser, sameOrigin);

const DAYS = { "7d": 7, "30d": 30, "90d": 90 };

function requireLab() {
  if (!labEnabled()) {
    throw new HttpError(503, "lab_not_configured", "The Prompt Lab isn't switched on for this server yet (GEMINI_API_KEY is missing).");
  }
}

// ---- Prompt versions (from your app's real traces) ----
promptsRouter.get(
  "/projects/:ref/prompt-versions",
  route(async (req, res) => {
    const project = await myProject(req);
    const { range } = validate(versionsQuery, req.query);
    const from = new Date(Date.now() - DAYS[range] * 86_400_000);
    const rows = await prompts.versions(project.id, from);
    const versions = rows.map((r) => {
      let cost = 0;
      let priced = 0;
      for (const m of r.models) {
        const c = costUsd(m.model, m.tokens_in, m.tokens_out);
        if (c != null) {
          cost += c;
          priced += m.calls;
        }
      }
      return {
        name: r.name,
        version: r.version,
        calls: r.calls,
        errorRate: r.calls ? r.errors / r.calls : 0,
        fallbackRate: r.calls ? r.fallbacks / r.calls : 0,
        p50Ms: r.p50_ms,
        p95Ms: r.p95_ms,
        avgTokensIn: r.avg_in,
        avgTokensOut: r.avg_out,
        costPerCall: priced ? cost / priced : null,
        firstSeen: r.first_seen,
        lastSeen: r.last_seen,
        models: r.models.map((m) => ({ model: m.model, calls: m.calls })),
      };
    });
    res.json({ range, versions });
  }),
);

// ---- Prompt Lab ----
promptsRouter.get(
  "/projects/:ref/lab",
  route(async (req, res) => {
    const project = await myProject(req);
    const [runs, usedToday] = await Promise.all([prompts.listLabRuns(project.id), prompts.labRunsToday(project.id)]);
    res.json({
      enabled: labEnabled(),
      models: offeredModels(),
      helperModel: helperModel(),
      usedToday,
      limitPerDay: config.limits.labRunsPerDay,
      runs,
    });
  }),
);

promptsRouter.post(
  "/projects/:ref/lab",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    requireLab();
    const body = validate(labBody(offeredModels()), req.body);
    if ((await prompts.labRunsToday(project.id)) >= config.limits.labRunsPerDay) {
      throw new HttpError(429, "lab_limit", `This project used its ${config.limits.labRunsPerDay} Lab checks for today. Try again tomorrow.`);
    }
    // Keep the server's order (cheapest first), whatever order they were picked in.
    const models = body.models ? offeredModels().filter((m) => body.models.includes(m)) : offeredModels();
    const result = await analyze(body.prompt, models, { test: body.test });
    const run = await prompts.addLabRun(project.id, req.user.id, body.prompt, body.test, { models, ...result });
    res.status(201).json({ run: { id: run.id, created_at: run.created_at, prompt: body.prompt, tested: body.test, result: { models, ...result } } });
  }),
);

promptsRouter.get(
  "/projects/:ref/lab/:runId",
  route(async (req, res) => {
    const project = await myProject(req);
    const run = await prompts.getLabRun(project.id, validate(idParam, req.params.runId));
    if (!run) throw new HttpError(404, "lab_run_not_found", "That Lab run does not exist.");
    res.json({ run });
  }),
);

// ---- Evals ----
const setBody = () => evalSetBody(config.limits);

promptsRouter.get(
  "/projects/:ref/evals",
  route(async (req, res) => {
    const project = await myProject(req);
    const [sets, usedToday] = await Promise.all([prompts.listSets(project.id), prompts.evalRunsToday(project.id)]);
    res.json({
      sets,
      enabled: labEnabled(),
      models: offeredModels(),
      checkTypes: CHECK_TYPES,
      limits: {
        sets: config.limits.evalSetsPerProject,
        cases: config.limits.evalCases,
        variants: config.limits.evalVariants,
        checks: config.limits.evalChecks,
        runsPerDay: config.limits.evalRunsPerDay,
      },
      usedToday,
    });
  }),
);

promptsRouter.post(
  "/projects/:ref/evals",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const body = validate(setBody(), req.body);
    if ((await prompts.countSets(project.id)) >= config.limits.evalSetsPerProject) {
      throw new HttpError(409, "eval_limit", `A project can have ${config.limits.evalSetsPerProject} evals.`);
    }
    const set = await prompts.createSet(project.id, req.user.id, body);
    await audit.record(project.id, req.user.id, "eval.created", { name: set.name });
    res.status(201).json({ set });
  }),
);

promptsRouter.get(
  "/projects/:ref/evals/:setId",
  route(async (req, res) => {
    const project = await myProject(req);
    const setId = validate(idParam, req.params.setId);
    const set = await prompts.getSet(project.id, setId);
    if (!set) throw new HttpError(404, "eval_not_found", "That eval does not exist.");
    res.json({ set, runs: await prompts.listEvalRuns(project.id, setId) });
  }),
);

promptsRouter.put(
  "/projects/:ref/evals/:setId",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const body = validate(setBody(), req.body);
    const set = await prompts.updateSet(project.id, validate(idParam, req.params.setId), body);
    if (!set) throw new HttpError(404, "eval_not_found", "That eval does not exist.");
    await audit.record(project.id, req.user.id, "eval.updated", { name: set.name });
    res.json({ set });
  }),
);

promptsRouter.delete(
  "/projects/:ref/evals/:setId",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const set = await prompts.deleteSet(project.id, validate(idParam, req.params.setId));
    if (!set) throw new HttpError(404, "eval_not_found", "That eval does not exist.");
    await audit.record(project.id, req.user.id, "eval.deleted", { name: set.name });
    res.status(204).end();
  }),
);

promptsRouter.post(
  "/projects/:ref/evals/:setId/run",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    requireLab();
    const set = await prompts.getSet(project.id, validate(idParam, req.params.setId));
    if (!set) throw new HttpError(404, "eval_not_found", "That eval does not exist.");
    const body = validate(evalRunBody(offeredModels()), req.body);
    if ((await prompts.evalRunsToday(project.id)) >= config.limits.evalRunsPerDay) {
      throw new HttpError(429, "eval_run_limit", `This project used its ${config.limits.evalRunsPerDay} eval runs for today. Try again tomorrow.`);
    }
    const models = offeredModels().filter((m) => body.models.includes(m));
    const { summary, results, judgeError } = await runEval(set, models);
    const run = await prompts.addEvalRun(project.id, set.id, req.user.id, models, summary, results);
    res.status(201).json({ run: { id: run.id, set_id: set.id, created_at: run.created_at, models, summary, results, judgeError } });
  }),
);

promptsRouter.get(
  "/projects/:ref/eval-runs/:runId",
  route(async (req, res) => {
    const project = await myProject(req);
    const run = await prompts.getEvalRun(project.id, validate(idParam, req.params.runId));
    if (!run) throw new HttpError(404, "eval_run_not_found", "That eval run does not exist.");
    res.json({ run });
  }),
);

// ---- Retention ----
promptsRouter.put(
  "/projects/:ref/retention",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { days } = validate(retentionBody, req.body);
    const saved = await prompts.setRetention(project.id, days);
    await audit.record(project.id, req.user.id, "retention.changed", { from: project.retention_days, to: saved });
    res.json({ retention_days: saved });
  }),
);
