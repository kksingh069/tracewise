// SQL for project members, invite links and requests to join.
import { sql } from "../db.js";
import { randomToken, sha256 } from "../lib/crypto.js";

export const listForProject = (projectId) => sql`
  SELECT u.id AS user_id, u.login, u.name, u.avatar_url, m.role, m.created_at
  FROM project_members m
  JOIN users u ON u.id = m.user_id
  WHERE m.project_id = ${projectId}
  ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'member' THEN 1 ELSE 2 END, m.created_at
`;

export async function count(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM project_members WHERE project_id = ${projectId}`;
  return row.n;
}

export async function find(projectId, userId) {
  const [row] = await sql`SELECT user_id, role FROM project_members WHERE project_id = ${projectId} AND user_id = ${userId}`;
  return row || null;
}

export async function setRole(projectId, userId, role) {
  const [row] = await sql`
    UPDATE project_members SET role = ${role}
    WHERE project_id = ${projectId} AND user_id = ${userId} AND role <> 'owner'
    RETURNING user_id, role`;
  return row || null;
}

export async function remove(projectId, userId) {
  const rows = await sql`
    DELETE FROM project_members WHERE project_id = ${projectId} AND user_id = ${userId} AND role <> 'owner'
    RETURNING user_id`;
  return rows.length > 0;
}

// ---- Invite links ----

// Makes a link secret like "twinv_…". Only its hash is stored; the link is shown once.
// A link works until the owner cancels it. The table still has an expires_at column
// from when links lasted 7 days; new links store 'infinity' there and nothing reads it.
export async function createInvite(projectId, role, createdBy) {
  const token = `twinv_${randomToken(24)}`;
  const [record] = await sql`
    INSERT INTO invites (project_id, role, token_hash, created_by, expires_at)
    VALUES (${projectId}, ${role}, ${sha256(token)}, ${createdBy}, 'infinity')
    RETURNING id, role, created_at`;
  return { token, record };
}

// Links that still work.
export const pendingInvites = (projectId) => sql`
  SELECT i.id, i.role, i.created_at, u.login AS created_by
  FROM invites i LEFT JOIN users u ON u.id = i.created_by
  WHERE i.project_id = ${projectId} AND i.used_at IS NULL AND i.revoked_at IS NULL
  ORDER BY i.created_at DESC
`;

export async function revokeInvite(projectId, inviteId) {
  const [row] = await sql`
    UPDATE invites SET revoked_at = now()
    WHERE id = ${inviteId} AND project_id = ${projectId} AND used_at IS NULL AND revoked_at IS NULL
    RETURNING id, role`;
  return row || null;
}

// What an invite link points to — for the "Join Career OS as viewer?" page.
export async function findInvite(token) {
  const [row] = await sql`
    SELECT i.id, i.role, i.used_at, i.revoked_at, p.id AS project_id, p.slug, p.name AS project_name,
           u.login AS invited_by
    FROM invites i
    JOIN projects p ON p.id = i.project_id
    LEFT JOIN users u ON u.id = i.created_by
    WHERE i.token_hash = ${sha256(token)}`;
  return row || null;
}

// ---- Requests to join ----
// Opening a link never lets anyone in: it makes a request, and the owner decides.

// Returns the new request, or null if this person already asked.
export async function askToJoin(inv, userId) {
  const [row] = await sql`
    INSERT INTO join_requests (project_id, user_id, invite_id, role)
    VALUES (${inv.project_id}, ${userId}, ${inv.id}, ${inv.role})
    ON CONFLICT DO NOTHING
    RETURNING id, role`;
  return row || null;
}

// This person's request: the open one for the project, else the one made with this link.
export async function findRequest(inv, userId) {
  const [row] = await sql`
    SELECT id, status FROM join_requests
    WHERE user_id = ${userId} AND (invite_id = ${inv.id} OR (project_id = ${inv.project_id} AND status = 'waiting'))
    ORDER BY (status = 'waiting') DESC LIMIT 1`;
  return row || null;
}

export async function countWaiting(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM join_requests WHERE project_id = ${projectId} AND status = 'waiting'`;
  return row.n;
}

export const waitingRequests = (projectId) => sql`
  SELECT r.id, r.role, r.created_at, u.login, u.name, u.email, u.avatar_url
  FROM join_requests r JOIN users u ON u.id = r.user_id
  WHERE r.project_id = ${projectId} AND r.status = 'waiting'
  ORDER BY r.created_at`;

// Approves a request and adds the person in one statement, so they are never half in.
export async function approve(projectId, requestId) {
  const [row] = await sql`
    WITH r AS (
      UPDATE join_requests SET status = 'approved', decided_at = now()
      WHERE id = ${requestId} AND project_id = ${projectId} AND status = 'waiting'
      RETURNING project_id, user_id, role
    ), joined AS (
      INSERT INTO project_members (project_id, user_id, role)
      SELECT project_id, user_id, role FROM r
      ON CONFLICT (project_id, user_id) DO NOTHING
    )
    SELECT r.user_id, r.role, u.login, u.name, u.email FROM r JOIN users u ON u.id = r.user_id`;
  return row || null;
}

export async function decline(projectId, requestId) {
  const [row] = await sql`
    UPDATE join_requests r SET status = 'declined', decided_at = now()
    FROM users u
    WHERE r.id = ${requestId} AND r.project_id = ${projectId} AND r.status = 'waiting' AND u.id = r.user_id
    RETURNING r.user_id, r.role, u.login`;
  return row || null;
}
