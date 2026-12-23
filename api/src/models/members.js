// SQL for project members and invite links.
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
export async function createInvite(projectId, role, createdBy, days = 7) {
  const token = `twinv_${randomToken(24)}`;
  const [record] = await sql`
    INSERT INTO invites (project_id, role, token_hash, created_by, expires_at)
    VALUES (${projectId}, ${role}, ${sha256(token)}, ${createdBy}, now() + make_interval(days => ${days}))
    RETURNING id, role, created_at, expires_at`;
  return { token, record };
}

// Invites still waiting to be used.
export const pendingInvites = (projectId) => sql`
  SELECT i.id, i.role, i.created_at, i.expires_at, u.login AS created_by
  FROM invites i LEFT JOIN users u ON u.id = i.created_by
  WHERE i.project_id = ${projectId} AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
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
    SELECT i.id, i.role, i.expires_at, i.used_at, i.revoked_at, p.id AS project_id, p.slug, p.name AS project_name,
           u.login AS invited_by
    FROM invites i
    JOIN projects p ON p.id = i.project_id
    LEFT JOIN users u ON u.id = i.created_by
    WHERE i.token_hash = ${sha256(token)}`;
  return row || null;
}

// Uses the invite: adds you to the project and marks the link as used — in one
// statement, so two people can't both use a single-use link at the same moment.
// Returns null if the link is used, revoked or expired.
export async function acceptInvite(token, userId) {
  const [row] = await sql`
    WITH used AS (
      UPDATE invites SET used_at = now(), used_by = ${userId}
      WHERE token_hash = ${sha256(token)} AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
      RETURNING project_id, role
    ), joined AS (
      INSERT INTO project_members (project_id, user_id, role)
      SELECT project_id, ${userId}, role FROM used
      ON CONFLICT (project_id, user_id) DO NOTHING
      RETURNING project_id, role
    )
    SELECT used.project_id, used.role, (SELECT count(*) FROM joined)::int AS added FROM used`;
  return row || null;
}
