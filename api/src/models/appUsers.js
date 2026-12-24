// SQL for the users of YOUR app (user_ref on traces) — not Tracewise members.
// The grouping is done by the stored functions in migration 006.
import { sql } from "../db.js";

const pattern = (q) => (q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null);

// One row per user. With `exact`, only that one user.
export function list(projectId, from, to, q = null, exact = null) {
  if (exact) {
    return sql`SELECT * FROM project_users(${projectId}, ${from}, ${to}, NULL, 1000) WHERE user_ref = ${exact}`;
  }
  return sql`SELECT * FROM project_users(${projectId}, ${from}, ${to}, ${pattern(q)}, 100)`;
}

// How many distinct users, and how many calls came without a user.
export async function totals(projectId, from, to) {
  const [row] = await sql`
    SELECT count(DISTINCT user_ref)::int AS users,
           count(*) FILTER (WHERE user_ref IS NULL)::int AS anonymous_calls,
           count(*)::int AS calls
    FROM traces
    WHERE project_id = ${projectId} AND started_at >= ${from} AND started_at < ${to}`;
  return row;
}

export const sessions = (projectId, userRef, from, to) =>
  sql`SELECT * FROM user_sessions(${projectId}, ${userRef}, ${from}, ${to}, 30)`;
