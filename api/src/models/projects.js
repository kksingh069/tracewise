// SQL for the projects table.
// Every query includes owner_id, so a user can only ever see or change their own projects.
import { sql } from "../db.js";

export async function listForUser(userId) {
  return sql`
    SELECT p.id, p.name, p.retention_days, p.created_at,
           (SELECT count(*)::int FROM api_keys k
             WHERE k.project_id = p.id AND k.revoked_at IS NULL) AS active_keys,
           (SELECT count(*)::int FROM traces t WHERE t.project_id = p.id) AS trace_count
    FROM projects p
    WHERE p.owner_id = ${userId}
    ORDER BY p.created_at ASC
  `;
}

export async function countForUser(userId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM projects WHERE owner_id = ${userId}`;
  return row.n;
}

export async function findForUser(userId, projectId) {
  const [project] = await sql`
    SELECT id, name, retention_days, created_at
    FROM projects
    WHERE id = ${projectId} AND owner_id = ${userId}
  `;
  return project || null;
}

export async function create(userId, name) {
  const [project] = await sql`
    INSERT INTO projects (owner_id, name)
    VALUES (${userId}, ${name})
    RETURNING id, name, retention_days, created_at
  `;
  return { ...project, active_keys: 0, trace_count: 0 };
}

export async function rename(userId, projectId, name) {
  const [project] = await sql`
    UPDATE projects SET name = ${name}
    WHERE id = ${projectId} AND owner_id = ${userId}
    RETURNING id, name, retention_days, created_at
  `;
  return project || null;
}

// Deletes the project and (by ON DELETE CASCADE) its keys and traces.
export async function remove(userId, projectId) {
  const rows = await sql`
    DELETE FROM projects WHERE id = ${projectId} AND owner_id = ${userId} RETURNING id
  `;
  return rows.length > 0;
}
