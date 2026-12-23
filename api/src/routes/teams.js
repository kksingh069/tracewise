// Teams: members, roles, invite links and the activity (audit) log.
//
//   GET    /v1/projects/:ref/members                 → members (+ open invites for owners)
//   POST   /v1/projects/:ref/invites   {role}         → new invite link, shown ONCE   (owner)
//   DELETE /v1/projects/:ref/invites/:inviteId        → cancel an invite link        (owner)
//   PATCH  /v1/projects/:ref/members/:userId {role}   → change someone's role        (owner)
//   DELETE /v1/projects/:ref/members/:userId          → remove someone (owner) or leave (yourself)
//   GET    /v1/projects/:ref/activity                 → who did what, newest first
//   GET    /v1/invites/:token                         → what this invite is for
//   POST   /v1/invites/:token/accept                  → join the project
import { Router } from "express";
import { config } from "../config.js";
import { HttpError, route, validate } from "../lib/http.js";
import { idParam, inviteToken, roleBody } from "../lib/schemas.js";
import { requireUser, sameOrigin } from "../middleware/auth.js";
import * as members from "../models/members.js";
import * as audit from "../models/audit.js";
import { myProject } from "./projects.js";

export const teamsRouter = Router();
teamsRouter.use(requireUser, sameOrigin);

teamsRouter.get(
  "/projects/:ref/members",
  route(async (req, res) => {
    const project = await myProject(req);
    const list = await members.listForProject(project.id);
    const invites = project.role === "owner" ? await members.pendingInvites(project.id) : [];
    res.json({ members: list, invites, limit: config.limits.membersPerProject });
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
    const already = await members.find(inv.project_id, req.user.id);
    res.json({
      invite: {
        state,
        role: inv.role,
        project: { name: inv.project_name, slug: inv.slug },
        invitedBy: inv.invited_by,
        expiresAt: inv.expires_at,
        alreadyMember: Boolean(already),
      },
    });
  }),
);

teamsRouter.post(
  "/invites/:token/accept",
  route(async (req, res) => {
    const token = validate(inviteToken, req.params.token);
    const inv = await members.findInvite(token);
    if (!inv) throw new HttpError(404, "invite_not_found", "This invite link isn't valid.");
    if (await members.find(inv.project_id, req.user.id)) {
      return res.json({ project: { slug: inv.slug }, joined: false }); // already in: just open it
    }
    const used = await members.acceptInvite(token, req.user.id);
    if (!used) throw new HttpError(410, "invite_closed", "This invite was already used, cancelled or has expired.");
    await audit.record(inv.project_id, req.user.id, "member.joined", { role: used.role });
    res.json({ project: { slug: inv.slug }, joined: true });
  }),
);
