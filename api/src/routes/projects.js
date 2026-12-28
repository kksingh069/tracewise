// Projects, their API keys and traces. Everything here needs a signed-in user.
// `:ref` is a project's number (12) or its slug ("career-os").
//
// Who may do what:
//   viewer → read everything                       (GET routes)
//   member → + create/revoke API keys, remove example data
//   owner  → + rename, delete, manage members      (see routes/teams.js)
//
//   GET    /v1/me                               → who am I?
//   GET    /v1/projects                         → projects I'm a member of (with my role)
//   POST   /v1/projects            {name}       → create (max 3 that you own)
//   GET    /v1/projects/:ref                    → one project
//   PATCH  /v1/projects/:ref       {name}       → rename                 (owner)
//   DELETE /v1/projects/:ref                    → delete everything      (owner)
//   GET    /v1/projects/:ref/keys               → keys (without the secret)
//   POST   /v1/projects/:ref/keys  {name}       → new key, shown ONCE    (member)
//   DELETE /v1/projects/:ref/keys/:keyId        → revoke                 (member)
//   GET    /v1/projects/:ref/traces             → traces, newest first (filters: see traceFilters)
//   GET    /v1/projects/:ref/traces/:traceId    → one trace with its attempts
//   DELETE /v1/projects/:ref/demo-traces        → remove old example traces (member)
//   GET    /v1/projects/:ref/overview           → dashboard numbers (?range=24h|7d|30d&tz=Asia/Kolkata)
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { idParam, keyBody, overviewQuery, projectBody, projectRef, traceListQuery, uuidParam } from "../lib/schemas.js";
import { isAdmin, requireUser, sameOrigin } from "../middleware/auth.js";
import * as projects from "../models/projects.js";
import * as apiKeys from "../models/apiKeys.js";
import * as traces from "../models/traces.js";
import * as audit from "../models/audit.js";
import * as alerts from "../models/alerts.js";
import * as members from "../models/members.js";
import { buildOverview } from "../services/overview.js";

export const v1Router = Router();
v1Router.use(requireUser, sameOrigin);

const RANK = { viewer: 1, member: 2, owner: 3 };

// Loads :ref as a project I'm a member of, and checks my role is at least `need`.
// Not a member → 404 (we don't reveal that the project exists).
// Member without the right role → 403 with a clear message.
export async function myProject(req, need = "viewer") {
  const ref = validate(projectRef, req.params.ref);
  const project = await projects.findForUser(req.user.id, ref);
  if (!project) throw new HttpError(404, "project_not_found", "That project does not exist.");
  if (RANK[project.role] < RANK[need]) {
    throw new HttpError(403, "not_allowed", `Only a project ${need} can do this. You are a ${project.role}.`);
  }
  return project;
}

v1Router.get("/me", (req, res) => {
  const { id, login, name, avatar_url, email } = req.user;
  res.json({ user: { id, login, name, avatarUrl: avatar_url, email, isAdmin: isAdmin(req.user) } });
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
    if ((await projects.countOwnedBy(req.user.id)) >= config.limits.projectsPerUser) {
      throw new HttpError(409, "project_limit", `The free plan allows ${config.limits.projectsPerUser} projects.`);
    }
    const project = await projects.create(req.user.id, name);
    await alerts.addRecommended(project.id, req.user.id); // so alerts work from the first trace
    await audit.record(project.id, req.user.id, "project.created", { name });
    res.status(201).json({ project });
  }),
);

v1Router.get(
  "/projects/:ref",
  route(async (req, res) => {
    const project = await myProject(req);
    const [traceCount, firing, demoCount, waiting] = await Promise.all([
      traces.countForProject(project.id),
      alerts.countFiring(project.id),
      traces.countDemo(project.id),
      project.role === "owner" ? members.countWaiting(project.id) : 0,
    ]);
    res.json({ project: { ...project, trace_count: traceCount, firing_alerts: firing, demo_count: demoCount, waiting_requests: waiting } });
  }),
);

v1Router.patch(
  "/projects/:ref",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { name } = validate(projectBody, req.body);
    const updated = await projects.rename(project.id, name);
    await audit.record(project.id, req.user.id, "project.renamed", { from: project.name, to: name });
    res.json({ project: { ...updated, role: project.role } });
  }),
);

v1Router.delete(
  "/projects/:ref",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    await projects.remove(project.id); // the audit log goes with it
    res.status(204).end();
  }),
);

v1Router.get(
  "/projects/:ref/keys",
  route(async (req, res) => {
    const project = await myProject(req);
    res.json({ keys: await apiKeys.listForProject(project.id) });
  }),
);

v1Router.post(
  "/projects/:ref/keys",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const { name } = validate(keyBody, req.body);
    if ((await apiKeys.countActive(project.id)) >= config.limits.activeKeysPerProject) {
      throw new HttpError(409, "key_limit", `A project can have ${config.limits.activeKeysPerProject} active keys.`);
    }
    const { key, record } = await apiKeys.create(project.id, name);
    await audit.record(project.id, req.user.id, "key.created", { name, last4: record.key_last4 });
    // no-store: browsers and proxies must not keep a copy of this response.
    res.set("cache-control", "no-store").status(201).json({ key, record });
  }),
);

v1Router.delete(
  "/projects/:ref/keys/:keyId",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const keyId = validate(idParam, req.params.keyId);
    const record = await apiKeys.revoke(project.id, keyId);
    if (!record) throw new HttpError(404, "key_not_found", "That key does not exist or is already revoked.");
    await audit.record(project.id, req.user.id, "key.revoked", { name: record.name, last4: record.key_last4 });
    res.json({ record });
  }),
);

v1Router.get(
  "/projects/:ref/traces",
  route(async (req, res) => {
    const project = await myProject(req);
    const { before, limit, ...filters } = validate(traceListQuery, req.query);
    const [at, id] = before ? before.split("|") : [];
    const page = await traces.listPage(project.id, filters, { before: before ? { at, id } : null, limit });
    // Counts only on the first page: they're for the filter tabs.
    const counts = before ? undefined : await traces.statusCounts(project.id, filters);
    res.json({ ...page, counts });
  }),
);

v1Router.get(
  "/projects/:ref/traces/:traceId",
  route(async (req, res) => {
    const project = await myProject(req);
    const traceId = validate(uuidParam, req.params.traceId);
    const trace = await traces.findWithAttempts(project.id, traceId);
    if (!trace) throw new HttpError(404, "trace_not_found", "That trace does not exist.");
    res.json({ trace });
  }),
);

// Older projects may still hold example traces (tagged demo=true) from the
// "add demo traces" button that used to exist. This deletes only those.
v1Router.delete(
  "/projects/:ref/demo-traces",
  route(async (req, res) => {
    const project = await myProject(req, "member");
    const deleted = await traces.deleteDemo(project.id);
    await audit.record(project.id, req.user.id, "demo.removed", { traces: deleted });
    res.json({ deleted });
  }),
);

v1Router.get(
  "/projects/:ref/overview",
  route(async (req, res) => {
    const project = await myProject(req);
    const query = validate(overviewQuery, req.query);
    res.json(await buildOverview(project.id, query));
  }),
);
