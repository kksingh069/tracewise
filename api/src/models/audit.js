// The audit log: who did what, and when.
import { sql } from "../db.js";

export async function record(projectId, userId, action, details = {}) {
  await sql`
    INSERT INTO audit_log (project_id, user_id, action, details)
    VALUES (${projectId}, ${userId}, ${action}, ${JSON.stringify(details)}::jsonb)`;
}

export const list = (projectId, limit = 100) => sql`
  SELECT a.id, a.action, a.details, a.created_at, u.login, u.name, u.avatar_url
  FROM audit_log a
  LEFT JOIN users u ON u.id = a.user_id
  WHERE a.project_id = ${projectId}
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT ${limit}
`;
