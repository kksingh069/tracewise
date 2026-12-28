// Teams: members, roles, invite links, requests to join and the activity (audit) log.
//
//   GET    /v1/projects/:ref/members                 → members (+ open invites and requests for owners)
//   POST   /v1/projects/:ref/invites   {role}         → new invite link, shown ONCE   (owner)
//   DELETE /v1/projects/:ref/invites/:inviteId        → cancel an invite link        (owner)
//   PATCH  /v1/projects/:ref/members/:userId {role}   → change someone's role        (owner)
//   DELETE /v1/projects/:ref/members/:userId          → remove someone (owner) or leave (yourself)
//   GET    /v1/projects/:ref/activity                 → who did what, newest first
//   GET    /v1/invites/:token                         → what this invite is for
//   POST   /v1/invites/:token/request                 → ask to join; the owner gets an email
//   POST   /v1/projects/:ref/requests/:id/approve     → let that person in         (owner)
//   POST   /v1/projects/:ref/requests/:id/decline     → don't                      (owner)
import { Router } from "express";
import { config } from "../config.js";
import * as emails from "../lib/emails.js";
import { sendLater } from "../lib/mail.js";
import { HttpError, route, validate } from "../lib/http.js";
import { idParam, inviteToken, roleBody } from "../lib/schemas.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as members from "../models/members.js";
import * as alerts from "../models/alerts.js";
import * as audit from "../models/audit.js";
import { myProject } from "./projects.js";

export const teamsRouter = Router();
teamsRouter.use(requireUser, sameOrigin);

teamsRouter.get(
  "/projects/:ref/members",
  route(async (req, res) => {
    const project = await myProject(req);
    const isOwner = project.role === "owner";
    const [list, invites, requests] = await Promise.all([
      members.listForProject(project.id),
      isOwner ? members.pendingInvites(project.id) : [],
      isOwner ? members.waitingRequests(project.id) : [],
    ]);
    res.json({ members: list, invites, requests, limit: config.limits.membersPerProject });
  }),
);

teamsRouter.post(
  "/projects/:ref/invites",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const { role } = validate(roleBody, req.body);
    if ((await members.count(project.id)) >= config.limits.membersPerProject) {
      throw new HttpError(409, "member_limit", `A project can have ${config.limits.membersPerProject} members.`);
    }
    const { token, record } = await members.createInvite(project.id, role, req.user.id);
    await audit.record(project.id, req.user.id, "invite.created", { role });
    res
      .set("cache-control", "no-store")
      .status(201)
      .json({ link: `${config.webUrl}/invite/${token}`, record });
  }),
);

teamsRouter.delete(
  "/projects/:ref/invites/:inviteId",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const row = await members.revokeInvite(project.id, validate(idParam, req.params.inviteId));
    if (!row) throw new HttpError(404, "invite_not_found", "That invite is already used or cancelled.");
    await audit.record(project.id, req.user.id, "invite.revoked", { role: row.role });
    res.status(204).end();
  }),
);

teamsRouter.patch(
  "/projects/:ref/members/:userId",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const userId = validate(idParam, req.params.userId);
    const { role } = validate(roleBody, req.body);
    const before = await members.find(project.id, userId);
    if (!before) throw new HttpError(404, "member_not_found", "That person is not in this project.");
    if (before.role === "owner") throw new HttpError(409, "owner_role", "The owner's role can't be changed.");
    await members.setRole(project.id, userId, role);
    await audit.record(project.id, req.user.id, "member.role_changed", { userId, from: before.role, to: role });
    res.json({ member: { user_id: userId, role } });
  }),
);

teamsRouter.delete(
  "/projects/:ref/members/:userId",
  route(async (req, res) => {
    const userId = validate(idParam, req.params.userId);
    const leaving = String(userId) === String(req.user.id);
    // Anyone may leave; only the owner may remove someone else.
    const project = await myProject(req, leaving ? "viewer" : "owner");
    const target = await members.find(project.id, userId);
    if (!target) throw new HttpError(404, "member_not_found", "That person is not in this project.");
    if (target.role === "owner") {
      throw new HttpError(409, "owner_cannot_leave", "The owner can't leave. Delete the project instead.");
    }
    await members.remove(project.id, userId);
    await audit.record(project.id, req.user.id, leaving ? "member.left" : "member.removed", { userId });
    res.status(204).end();
  }),
);

teamsRouter.get(
  "/projects/:ref/activity",
  route(async (req, res) => {
    const project = await myProject(req);
    res.json({ activity: await audit.list(project.id) });
  }),
);

function inviteState(inv) {
  if (!inv) return "not_found";
  if (inv.revoked_at) return "revoked";
  if (inv.used_at) return "used";
  if (new Date(inv.expires_at) <= new Date()) return "expired";
  return "open";
}

teamsRouter.get(
  "/invites/:token",
  route(async (req, res) => {
    const inv = await members.findInvite(validate(inviteToken, req.params.token));
    const state = inviteState(inv);
    if (state === "not_found") throw new HttpError(404, "invite_not_found", "This invite link isn't valid.");
    const [already, request] = await Promise.all([
      members.find(inv.project_id, req.user.id),
      members.findRequest(inv, req.user.id),
    ]);
    res.json({
      invite: {
        state,
        role: inv.role,
        project: { name: inv.project_name, slug: inv.slug },
        invitedBy: inv.invited_by,
        expiresAt: inv.expires_at,
        alreadyMember: Boolean(already),
        request: request?.status ?? null, // waiting, approved or declined
      },
    });
  }),
);

teamsRouter.post(
  "/invites/:token/request",
  route(async (req, res) => {
    const inv = await members.findInvite(validate(inviteToken, req.params.token));
    if (!inv) throw new HttpError(404, "invite_not_found", "This invite link isn't valid.");
    if (await members.find(inv.project_id, req.user.id)) return res.json({ request: "approved" });
    if (inviteState(inv) !== "open") {
      throw new HttpError(410, "invite_closed", "This invite was already used, cancelled or has expired.");
    }
    const before = await members.findRequest(inv, req.user.id);
    if (before) return res.json({ request: before.status }); // asking twice changes nothing
    if ((await members.countWaiting(inv.project_id)) >= config.limits.waitingRequestsPerProject) {
      throw new HttpError(409, "request_limit", "Too many people are waiting already. Ask the owner to look at the requests first.");
    }
    if (await members.askToJoin(inv, req.user.id)) {
      await audit.record(inv.project_id, req.user.id, "join.requested", { role: inv.role });
      const { owner_email } = await alerts.settings(inv.project_id);
      sendLater(emails.joinRequest({ to: owner_email, project: inv.project_name, person: req.user, role: inv.role, page: `${config.webUrl}/${inv.slug}/team` }));
    }
    res.status(201).json({ request: "waiting" });
  }),
);

teamsRouter.post(
  "/projects/:ref/requests/:requestId/approve",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const requestId = validate(idParam, req.params.requestId);
    if ((await members.count(project.id)) >= config.limits.membersPerProject) {
      throw new HttpError(409, "member_limit", `A project can have ${config.limits.membersPerProject} members.`);
    }
    const person = await members.approve(project.id, requestId);
    if (!person) throw new HttpError(404, "request_not_found", "That request was already answered.");
    await audit.record(project.id, req.user.id, "join.approved", { login: person.login, role: person.role });
    sendLater(emails.joinApproved({ person, project: project.name, role: person.role, page: `${config.webUrl}/${project.slug}` }));
    res.json({ member: { user_id: person.user_id, role: person.role } });
  }),
);

teamsRouter.post(
  "/projects/:ref/requests/:requestId/decline",
  route(async (req, res) => {
    const project = await myProject(req, "owner");
    const person = await members.decline(project.id, validate(idParam, req.params.requestId));
    if (!person) throw new HttpError(404, "request_not_found", "That request was already answered.");
    await audit.record(project.id, req.user.id, "join.declined", { login: person.login });
    res.status(204).end();
  }),
);
