// SQL for prompt versions, the Prompt Lab history, evals and retention.
import { sql } from "../db.js";

export const versions = (projectId, from) => sql`SELECT * FROM prompt_versions(${projectId}, ${from})`;

// ---- Prompt Lab ----
export async function addLabRun(projectId, userId, prompt, tested, result) {
  const [row] = await sql`
    INSERT INTO lab_runs (project_id, created_by, prompt, tested, result)
    VALUES (${projectId}, ${userId}, ${prompt}, ${tested}, ${JSON.stringify(result)}::jsonb)
    RETURNING id, created_at`;
  return row;
}

// The list shows a short preview, not every answer.
export const listLabRuns = (projectId, limit = 20) => sql`
  SELECT l.id, left(l.prompt, 160) AS prompt, l.tested, l.created_at, u.login AS created_by,
         l.result -> 'pick' AS pick, (l.result -> 'shorter' ->> 'savedPct')::int AS saved_pct
  FROM lab_runs l LEFT JOIN users u ON u.id = l.created_by
  WHERE l.project_id = ${projectId}
  ORDER BY l.created_at DESC
  LIMIT ${limit}`;

export async function getLabRun(projectId, runId) {
  const [row] = await sql`
    SELECT l.id, l.prompt, l.tested, l.result, l.created_at, u.login AS created_by
    FROM lab_runs l LEFT JOIN users u ON u.id = l.created_by
    WHERE l.id = ${runId} AND l.project_id = ${projectId}`;
  return row || null;
}

export async function labRunsToday(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM lab_runs WHERE project_id = ${projectId} AND created_at > now() - interval '1 day'`;
  return row.n;
}

// ---- Evals ----
export const listSets = (projectId) => sql`
  SELECT s.id, s.name, s.variants, jsonb_array_length(s.cases)::int AS case_count, jsonb_array_length(s.checks)::int AS check_count,
         s.updated_at, r.id AS last_run_id, r.summary AS last_summary, r.created_at AS last_run_at
  FROM eval_sets s
  LEFT JOIN LATERAL (
    SELECT id, summary, created_at FROM eval_runs WHERE set_id = s.id ORDER BY created_at DESC LIMIT 1
  ) r ON true
  WHERE s.project_id = ${projectId}
  ORDER BY s.updated_at DESC`;

export async function countSets(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM eval_sets WHERE project_id = ${projectId}`;
  return row.n;
}

export async function getSet(projectId, setId) {
  const [row] = await sql`
    SELECT id, name, variants, cases, checks, created_at, updated_at
    FROM eval_sets WHERE id = ${setId} AND project_id = ${projectId}`;
  return row || null;
}

export async function createSet(projectId, userId, s) {
  const [row] = await sql`
    INSERT INTO eval_sets (project_id, name, variants, cases, checks, created_by)
    VALUES (${projectId}, ${s.name}, ${JSON.stringify(s.variants)}::jsonb, ${JSON.stringify(s.cases)}::jsonb,
            ${JSON.stringify(s.checks)}::jsonb, ${userId})
    RETURNING id, name, variants, cases, checks, created_at, updated_at`;
  return row;
}

export async function updateSet(projectId, setId, s) {
  const [row] = await sql`
    UPDATE eval_sets
    SET name = ${s.name}, variants = ${JSON.stringify(s.variants)}::jsonb, cases = ${JSON.stringify(s.cases)}::jsonb,
        checks = ${JSON.stringify(s.checks)}::jsonb, updated_at = now()
    WHERE id = ${setId} AND project_id = ${projectId}
    RETURNING id, name, variants, cases, checks, created_at, updated_at`;
  return row || null;
}

export async function deleteSet(projectId, setId) {
  const [row] = await sql`DELETE FROM eval_sets WHERE id = ${setId} AND project_id = ${projectId} RETURNING id, name`;
  return row || null;
}

export async function addEvalRun(projectId, setId, userId, models, summary, results) {
  const [row] = await sql`
    INSERT INTO eval_runs (project_id, set_id, created_by, models, summary, results)
    VALUES (${projectId}, ${setId}, ${userId}, ${models}, ${JSON.stringify(summary)}::jsonb, ${JSON.stringify(results)}::jsonb)
    RETURNING id, created_at`;
  return row;
}

export const listEvalRuns = (projectId, setId, limit = 10) => sql`
  SELECT r.id, r.models, r.summary, r.created_at, u.login AS created_by
  FROM eval_runs r LEFT JOIN users u ON u.id = r.created_by
  WHERE r.set_id = ${setId} AND r.project_id = ${projectId}
  ORDER BY r.created_at DESC
  LIMIT ${limit}`;

export async function getEvalRun(projectId, runId) {
  const [row] = await sql`
    SELECT r.id, r.set_id, r.models, r.summary, r.results, r.created_at, u.login AS created_by
    FROM eval_runs r LEFT JOIN users u ON u.id = r.created_by
    WHERE r.id = ${runId} AND r.project_id = ${projectId}`;
  return row || null;
}

export async function evalRunsToday(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM eval_runs WHERE project_id = ${projectId} AND created_at > now() - interval '1 day'`;
  return row.n;
}

// ---- Retention ----
export async function setRetention(projectId, days) {
  const [row] = await sql`UPDATE projects SET retention_days = ${days} WHERE id = ${projectId} RETURNING retention_days`;
  return row.retention_days;
}

export async function cleanup() {
  const [t] = await sql`SELECT delete_expired_traces() AS n`;
  const [h] = await sql`SELECT delete_expired_history() AS n`;
  return { traces: t.n, history: h.n };
}
