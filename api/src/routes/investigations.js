// The Investigator: why something went wrong, and a tested fix.
//
//   GET  /v1/projects/:ref/investigations               → reports, and whether fixes are allowed
//   POST /v1/projects/:ref/investigations  {metric, windowMinutes} → investigate now   (member)
//   GET  /v1/projects/:ref/investigations/:id           → one report
//   POST /v1/projects/:ref/investigations/:id/fix       → suggest a fix and test it     (member)
//   POST /v1/projects/:ref/investigations/:id/approve   → use the fix; saves it as an eval (member)
//   PUT  /v1/projects/:ref/ai-fixes        {enabled}    → may prompts go to the AI?     (owner)
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { enabledBody, evalSetBody, idParam, investigateBody } from "../lib/schemas.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as audit from "../models/audit.js";
import * as investigations from "../models/investigations.js";
import * as prompts from "../models/prompts.js";
import { suggestFix } from "../services/fixer.js";
import { labEnabled } from "../services/gemini.js";
import { investigate } from "../services/investigator.js";
import { myProject } from "./projects.js";

export const investigationsRouter = Router();
investigationsRouter.use(requireUser, sameOrigin);

// Until migration 012 has run, say so instead of showing a server error.
const MISSING = new Set(["42P01", "42703"]); // table / column doesn't exist
const ready = (fn) =>
  route(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (MISSING.has(err.code)) throw new HttpError(503, "investigator_not_ready", "The Investigator isn't switched on for this server yet (migration 012 hasn't run).");
      throw err;
    }
  });

async function myInvestigation(req, project) {
  const inv = await investigations.find(project.id, validate(idParam, req.params.id));
  if (!inv) throw new HttpError(404, "investigation_not_found", "That investigation does not exist.");
  return inv;
}

async function fixState(projectId) {
  const [allowed, usedToday] = await Promise.all([investigations.aiAllowed(projectId), investigations.fixesToday(projectId)]);
  return { ready: labEnabled(), allowed, usedToday, limitPerDay: config.limits.fixesPerDay, triesPerReport: config.limits.fixTries };
}

investigationsRouter.get(
  "/projects/:ref/investigations",
  ready(async (req, res) => {
    const project = await myProject(req);
    const [list, fixes] = await Promise.all([investigations.list(project.id), fixState(project.id)]);
    res.json({ investigations: list, fixes });
  }),
);

investigationsRouter.post(
  "/projects/:ref/investigations",
  ready(async (req, res) => {
    const project = await myProject(req, "member");
    const body = validate(investigateBody, req.body);
    if ((await investigations.countToday(project.id)) >= config.limits.investigationsPerDay) {
      throw new HttpError(429, "investigation_limit", `This project used its ${config.limits.investigationsPerDay} investigations for today. Try again tomorrow.`);
    }
    const { id } = await investigate(project.id, { ...body, userId: req.user.id });
    res.status(201).json({ id });
  }),
);

investigationsRouter.get(
  "/projects/:ref/investigations/:id",
  ready(async (req, res) => {
    const project = await myProject(req);
    const [investigation, fixes] = await Promise.all([myInvestigation(req, project), fixState(project.id)]);
    res.json({ investigation, fixes });
  }),
);

investigationsRouter.put(
  "/projects/:ref/ai-fixes",
  ready(async (req, res) => {
    const project = await myProject(req, "owner");
    const { enabled } = validate(enabledBody, req.body);
    await investigations.allowAi(project.id, enabled);
    await audit.record(project.id, req.user.id, enabled ? "ai_fixes.on" : "ai_fixes.off");
    res.json({ enabled });
  }),
);

investigationsRouter.post(
  "/projects/:ref/investigations/:id/fix",
  ready(async (req, res) => {
    const project = await myProject(req, "member");
    const inv = await myInvestigation(req, project);
    if (!inv.verdict.promptCanHelp) throw new HttpError(409, "prompt_cannot_help", "A new prompt wouldn't fix this problem.");
    if (!labEnabled()) throw new HttpError(503, "lab_not_configured", "Fixes aren't switched on for this server yet (it has no AI key).");
    if (!(await investigations.aiAllowed(project.id))) {
      throw new HttpError(403, "ai_not_allowed", "The project's owner hasn't allowed sending saved prompts to the AI.");
    }
    if ((await investigations.fixesToday(project.id)) >= config.limits.fixesPerDay) {
      throw new HttpError(429, "fix_limit", `This project used its ${config.limits.fixesPerDay} fixes for today. Try again tomorrow.`);
    }
    if (!(await investigations.startFix(project.id, inv.id, config.limits.fixTries))) {
      throw new HttpError(409, "fix_not_possible", "This report already has a fix, or one is being made right now.");
    }
    let fix;
    try {
      fix = await suggestFix(project.id, inv);
    } catch (err) {
      console.error("Suggesting a fix failed:", err.message);
      fix = { result: "failed", reason: "Something went wrong while testing the fix." };
    }
    await investigations.saveFix(inv.id, fix);
    res.status(201).json({ fix });
  }),
);

// Tracewise can't change the prompt inside your app. Approving records the decision and keeps
// both prompts with these calls as an eval, so the same problem can be tested for later.
investigationsRouter.post(
  "/projects/:ref/investigations/:id/approve",
  ready(async (req, res) => {
    const project = await myProject(req, "member");
    const inv = await myInvestigation(req, project);
    if (!(await investigations.approve(project.id, inv.id, req.user.id))) {
      throw new HttpError(409, "cannot_approve", "Only a fix that did better in the test can be approved, and only once.");
    }
    const { fix } = inv;
    const asEval = evalSetBody(config.limits).safeParse({
      name: `Fix: ${fix.name}`.slice(0, 60),
      variants: [
        { label: "current", template: `${fix.currentPrompt}\n\n{{input}}` },
        { label: "new", template: `${fix.newPrompt}\n\n{{input}}` },
      ],
      cases: fix.rows.map((r) => ({ input: r.input })),
      checks: fix.checks,
    });
    let evalId = null;
    if (asEval.success && (await prompts.countSets(project.id)) < config.limits.evalSetsPerProject) {
      evalId = (await prompts.createSet(project.id, req.user.id, asEval.data)).id;
    }
    await audit.record(project.id, req.user.id, "fix.approved", { name: fix.name, current: fix.score.current, new: fix.score.new, total: fix.score.total });
    res.json({ approved: true, evalId });
  }),
);
