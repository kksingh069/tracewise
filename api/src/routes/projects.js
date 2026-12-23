// Projects and their API keys. Everything here needs a signed-in user.
//
//   GET    /v1/me                              → who am I?
//   GET    /v1/projects                        → my projects
//   POST   /v1/projects            {name}      → create (max 3)
//   PATCH  /v1/projects/:id        {name}      → rename
//   DELETE /v1/projects/:id                    → delete (and its keys + traces)
//   GET    /v1/projects/:id/keys               → keys (without the secret)
//   POST   /v1/projects/:id/keys   {name}      → new key — the full key is returned ONCE
//   DELETE /v1/projects/:id/keys/:keyId        → revoke
//   GET    /v1/projects/:id                    → one project
//   GET    /v1/projects/:id/traces             → traces, newest first (?status=&q=&before=&limit=)
//   GET    /v1/projects/:id/traces/:traceId    → one trace with its attempts
//   POST   /v1/projects/:id/demo-traces        → add 24 sample traces
//   GET    /v1/projects/:id/overview           → dashboard numbers (?range=24h|7d|30d&tz=Asia/Kolkata)
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { idParam, keyBody, overviewQuery, projectBody, traceListQuery, uuidParam } from "../lib/schemas.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as projects from "../models/projects.js";
import * as apiKeys from "../models/apiKeys.js";
import * as traces from "../models/traces.js";
import { makeDemoTraces } from "../services/demoTraces.js";
import { buildOverview } from "../services/overview.js";

export const v1Router = Router();
v1Router.use(requireUser, sameOrigin);

v1Router.get("/me", (req, res) => {
  const { id, login, name, avatar_url, email } = req.user;
  res.json({ user: { id, login, name, avatarUrl: avatar_url, email } });
});

v1Router.get(
  "/projects",
  route(async (req, res) => {
    res.json({ projects: await projects.listForUser(req.user.id) });
  }),
);

v1Router.post(
  "/projects",
  route(async (req, res) => {
    const { name } = validate(projectBody, req.body);
    if ((await projects.countForUser(req.user.id)) >= config.limits.projectsPerUser) {
      throw new HttpError(409, "project_limit", `The free plan allows ${config.limits.projectsPerUser} projects.`);
    }
    res.status(201).json({ project: await projects.create(req.user.id, name) });
  }),
);

// Loads :id as one of *my* projects, or stops with 404. (404, not 403, so we
// don't reveal that someone else's project with that id exists.)
async function myProject(req) {
  const id = validate(idParam, req.params.id);
  const project = await projects.findForUser(req.user.id, id);
  if (!project) throw new HttpError(404, "project_not_found", "That project does not exist.");
  return project;
}

v1Router.patch(
  "/projects/:id",
  route(async (req, res) => {
    const project = await myProject(req);
    const { name } = validate(projectBody, req.body);
    res.json({ project: await projects.rename(req.user.id, project.id, name) });
  }),
);

v1Router.delete(
  "/projects/:id",
  route(async (req, res) => {
    const project = await myProject(req);
    await projects.remove(req.user.id, project.id);
    res.status(204).end();
  }),
);

v1Router.get(
  "/projects/:id/keys",
  route(async (req, res) => {
    const project = await myProject(req);
    res.json({ keys: await apiKeys.listForProject(project.id) });
  }),
);

v1Router.post(
  "/projects/:id/keys",
  route(async (req, res) => {
    const project = await myProject(req);
    const { name } = validate(keyBody, req.body);
    if ((await apiKeys.countActive(project.id)) >= config.limits.activeKeysPerProject) {
      throw new HttpError(409, "key_limit", `A project can have ${config.limits.activeKeysPerProject} active keys.`);
    }
    const { key, record } = await apiKeys.create(project.id, name);
    // no-store: browsers and proxies must not keep a copy of this response.
    res.set("cache-control", "no-store").status(201).json({ key, record });
  }),
);

v1Router.delete(
  "/projects/:id/keys/:keyId",
  route(async (req, res) => {
    const project = await myProject(req);
    const keyId = validate(idParam, req.params.keyId);
    const record = await apiKeys.revoke(project.id, keyId);
    if (!record) throw new HttpError(404, "key_not_found", "That key does not exist or is already revoked.");
    res.json({ record });
  }),
);

v1Router.get(
  "/projects/:id",
  route(async (req, res) => {
    const project = await myProject(req);
    res.json({ project: { ...project, trace_count: await traces.countForProject(project.id) } });
  }),
);

v1Router.get(
  "/projects/:id/traces",
  route(async (req, res) => {
    const project = await myProject(req);
    const query = validate(traceListQuery, req.query);
    const [at, id] = query.before ? query.before.split("|") : [];
    const page = await traces.listPage(project.id, {
      status: query.status === "all" ? null : query.status,
      q: query.q || null,
      before: query.before ? { at, id } : null,
      limit: query.limit,
    });
    // Counts only on the first page: they're for the filter tabs.
    const counts = query.before ? undefined : await traces.statusCounts(project.id);
    res.json({ ...page, counts });
  }),
);

v1Router.get(
  "/projects/:id/traces/:traceId",
  route(async (req, res) => {
    const project = await myProject(req);
    const traceId = validate(uuidParam, req.params.traceId);
    const trace = await traces.findWithAttempts(project.id, traceId);
    if (!trace) throw new HttpError(404, "trace_not_found", "That trace does not exist.");
    res.json({ trace });
  }),
);

v1Router.post(
  "/projects/:id/demo-traces",
  route(async (req, res) => {
    const project = await myProject(req);
    if ((await traces.countForProject(project.id)) >= config.limits.demoTracesMax) {
      throw new HttpError(409, "demo_limit", "This project already has plenty of traces.");
    }
    const result = await traces.insertBatch(project.id, makeDemoTraces(24));
    res.status(201).json(result);
  }),
);

v1Router.get(
  "/projects/:id/overview",
  route(async (req, res) => {
    const project = await myProject(req);
    const query = validate(overviewQuery, req.query);
    res.json(await buildOverview(project.id, query));
  }),
);
