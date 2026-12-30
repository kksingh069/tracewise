// SQL for the Investigator: the numbers it compares, and the saved reports.
//
// Every query looks at two periods: "now" (p.from → p.to, the period being investigated)
// and "before" (p.before → p.from, the 7 days ahead of it).
// p = { metric, slowMs, before, from, to }
import { sql } from "../db.js";

// Which calls count as bad. For cost and number of calls, every call counts.
const bad = `CASE $2::text
  WHEN 'error_rate' THEN t.status = 'error'
  WHEN 'fallback_rate' THEN t.status = 'fallback'
  WHEN 'p95_ms' THEN t.latency_ms >= $3::int
  ELSE true END`;

// sql`` only takes values, so a query that shares the piece above is put together here.
// Only fixed text from this file goes in; every value is still sent as a parameter.
function ask(text, projectId, p) {
  const values = { 1: projectId, 2: p.metric, 3: p.slowMs, 4: p.before, 5: p.from, 6: p.to };
  const strings = [];
  const args = [];
  let rest = text.replaceAll("BAD", bad);
  for (let m; (m = /\$([1-6])/.exec(rest)); rest = rest.slice(m.index + 2)) {
    strings.push(rest.slice(0, m.index));
    args.push(values[m[1]]);
  }
  strings.push(rest);
  return sql(Object.assign(strings, { raw: strings }), ...args);
}

const PERIOD = "t.project_id = $1::bigint AND t.started_at >= $4::timestamptz AND t.started_at < $6::timestamptz";
const NOW = "t.started_at >= $5::timestamptz";

export async function totals(projectId, p) {
  const [row] = await ask(
    `SELECT count(*) FILTER (WHERE ${NOW})::int AS calls,
            count(*) FILTER (WHERE ${NOW} AND BAD)::int AS bad,
            count(*) FILTER (WHERE NOT ${NOW})::int AS calls_before,
            count(*) FILTER (WHERE NOT ${NOW} AND BAD)::int AS bad_before,
            count(DISTINCT t.user_ref) FILTER (WHERE ${NOW} AND BAD)::int AS users,
            count(*) FILTER (WHERE ${NOW} AND BAD AND t.status = 'fallback')::int AS bad_fallbacks,
            count(*) FILTER (WHERE ${NOW} AND BAD AND EXISTS (SELECT 1 FROM attempts a WHERE a.trace_id = t.id AND a.ok))::int AS bad_answered,
            min(t.started_at) FILTER (WHERE ${NOW} AND BAD) AS first_bad,
            max(t.started_at) FILTER (WHERE ${NOW} AND BAD) AS last_bad,
            round(avg(t.tokens_in) FILTER (WHERE ${NOW} AND BAD))::int AS avg_in,
            round(avg(t.tokens_out) FILTER (WHERE ${NOW} AND BAD))::int AS avg_out,
            round(avg(t.tokens_in) FILTER (WHERE NOT ${NOW}))::int AS avg_in_before,
            round(avg(t.tokens_out) FILTER (WHERE NOT ${NOW}))::int AS avg_out_before
     FROM traces t WHERE ${PERIOD}`,
    projectId,
    p,
  );
  return row;
}

// Calls and bad calls for each feature, prompt version, answering model and user.
export const groups = (projectId, p) =>
  ask(
    `SELECT d.kind, d.value, min(t.name) AS name, min(t.prompt_version) AS version,
            count(*) FILTER (WHERE ${NOW})::int AS calls,
            count(*) FILTER (WHERE ${NOW} AND BAD)::int AS bad,
            count(*) FILTER (WHERE NOT ${NOW})::int AS calls_before,
            count(*) FILTER (WHERE NOT ${NOW} AND BAD)::int AS bad_before,
            min(t.started_at) AS first_seen
     FROM traces t
     CROSS JOIN LATERAL (VALUES ('feature', t.name), ('version', t.name || ' / ' || t.prompt_version),
                                ('model', t.final_model), ('user', t.user_ref)) AS d(kind, value)
     WHERE ${PERIOD} AND d.value IS NOT NULL
     GROUP BY d.kind, d.value
     HAVING count(*) FILTER (WHERE ${NOW}) > 0
     ORDER BY bad DESC, calls DESC
     LIMIT 200`,
    projectId,
    p,
  );

// Why model calls failed inside the bad calls: "12 calls hit rate_limit on gemini-3.8-flash".
export const failures = (projectId, p) =>
  ask(
    `SELECT a.provider, a.model, coalesce(a.error_code, 'error') AS code, max(a.http_status)::int AS http_status,
            count(DISTINCT t.id)::int AS calls, round(avg(a.latency_ms))::int AS avg_ms
     FROM traces t JOIN attempts a ON a.trace_id = t.id
     WHERE ${PERIOD} AND ${NOW} AND BAD AND NOT a.ok
     GROUP BY 1, 2, 3 ORDER BY 5 DESC LIMIT 20`,
    projectId,
    p,
  );

// How each model did in every call, good or bad.
export const modelHealth = (projectId, p) =>
  ask(
    `SELECT a.provider, a.model,
            count(*) FILTER (WHERE ${NOW})::int AS tried,
            count(*) FILTER (WHERE ${NOW} AND NOT a.ok)::int AS failed,
            count(*) FILTER (WHERE NOT ${NOW})::int AS tried_before,
            count(*) FILTER (WHERE NOT ${NOW} AND NOT a.ok)::int AS failed_before
     FROM traces t JOIN attempts a ON a.trace_id = t.id
     WHERE ${PERIOD} AND $2::text IS NOT NULL
     GROUP BY 1, 2
     HAVING count(*) FILTER (WHERE ${NOW}) > 0
     ORDER BY 3 DESC LIMIT 10`,
    projectId,
    p,
  );

export const examples = (projectId, p) =>
  ask(
    `SELECT t.id, t.name, t.status, t.prompt_version, t.final_model, t.latency_ms, t.started_at, left(t.error_message, 300) AS error_message
     FROM traces t WHERE ${PERIOD} AND ${NOW} AND BAD
     ORDER BY CASE WHEN $2::text = 'p95_ms' THEN t.latency_ms END DESC NULLS LAST, t.started_at DESC LIMIT 5`,
    projectId,
    p,
  );

// The period cut into 24 equal slices, for the chart.
export const timeline = (projectId, p) =>
  ask(
    `SELECT least(23, floor(24 * extract(epoch FROM t.started_at - $5::timestamptz) / extract(epoch FROM $6::timestamptz - $5::timestamptz)))::int AS slot,
            count(*)::int AS calls, count(*) FILTER (WHERE BAD)::int AS bad
     FROM traces t WHERE ${PERIOD} AND ${NOW}
     GROUP BY 1 ORDER BY 1`,
    projectId,
    p,
  );

// Real calls to try a fix on: the newest ones that saved their prompt, for one feature and version.
export const callsWithPrompts = (projectId, name, version, p, limit = 60) => sql`
  SELECT id, status, latency_ms, input, output, error_message, final_model, started_at
  FROM traces
  WHERE project_id = ${projectId} AND name = ${name} AND prompt_version IS NOT DISTINCT FROM ${version}
    AND started_at >= ${p.before} AND started_at < ${p.to}
    AND input IS NOT NULL AND NOT (jsonb_typeof(input) = 'object' AND input ? 'truncated')
  ORDER BY (status = 'error') DESC, started_at DESC
  LIMIT ${limit}`;

// ---- Saved reports ----

export async function add(projectId, userId, r) {
  const [row] = await sql`
    INSERT INTO investigations (project_id, created_by, metric, from_at, to_at, verdict, facts)
    VALUES (${projectId}, ${userId}, ${r.metric}, ${r.from}, ${r.to}, ${JSON.stringify(r.verdict)}::jsonb, ${JSON.stringify(r.facts)}::jsonb)
    RETURNING id, created_at`;
  return row;
}

export async function linkEvent(id, eventId) {
  await sql`UPDATE investigations SET event_id = ${eventId} WHERE id = ${id}`;
}

export const list = (projectId, limit = 30) => sql`
  SELECT i.id, i.metric, i.from_at, i.to_at, i.verdict, i.event_id IS NOT NULL AS from_alert, i.created_at, i.approved_at,
         i.fix ->> 'result' AS fix_result, (i.facts -> 'totals' ->> 'bad')::int AS bad, (i.facts -> 'totals' ->> 'calls')::int AS calls,
         u.login AS created_by
  FROM investigations i LEFT JOIN users u ON u.id = i.created_by
  WHERE i.project_id = ${projectId}
  ORDER BY i.created_at DESC, i.id DESC
  LIMIT ${limit}`;

export async function find(projectId, id) {
  const [row] = await sql`
    SELECT i.*, u.login AS created_by_login, a.login AS approved_by_login, e.title AS alert_title
    FROM investigations i
    LEFT JOIN users u ON u.id = i.created_by
    LEFT JOIN users a ON a.id = i.approved_by
    LEFT JOIN alert_events e ON e.id = i.event_id
    WHERE i.id = ${id} AND i.project_id = ${projectId}`;
  return row || null;
}

export async function countToday(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM investigations WHERE project_id = ${projectId} AND created_by IS NOT NULL AND created_at > now() - interval '1 day'`;
  return row.n;
}

// Alert event id → the report about it.
export const forEvents = (projectId) => sql`
  SELECT event_id, id FROM investigations WHERE project_id = ${projectId} AND event_id IS NOT NULL ORDER BY id DESC LIMIT 100`;

// ---- The fix ----

export async function aiAllowed(projectId) {
  const [row] = await sql`SELECT ai_fixes FROM projects WHERE id = ${projectId}`;
  return Boolean(row?.ai_fixes);
}

export async function allowAi(projectId, on) {
  await sql`UPDATE projects SET ai_fixes = ${on} WHERE id = ${projectId}`;
}

export async function fixesToday(projectId) {
  const [row] = await sql`
    SELECT coalesce(sum(fix_tries), 0)::int AS n FROM investigations
    WHERE project_id = ${projectId} AND fix_started_at > now() - interval '1 day'`;
  return row.n;
}

// Reserves the work, so two clicks at once can't both spend the free AI limit.
// A try that failed can be repeated; one that stopped halfway can after 5 minutes.
export async function startFix(projectId, id, maxTries) {
  const [row] = await sql`
    UPDATE investigations SET fix_started_at = now(), fix_tries = fix_tries + 1, fix = NULL
    WHERE id = ${id} AND project_id = ${projectId} AND fix_tries < ${maxTries}
      AND ((fix IS NULL AND (fix_started_at IS NULL OR fix_started_at < now() - interval '5 minutes')) OR fix ->> 'result' = 'failed')
    RETURNING id`;
  return Boolean(row);
}

export async function saveFix(id, fix) {
  await sql`UPDATE investigations SET fix = ${JSON.stringify(fix)}::jsonb WHERE id = ${id}`;
}

export async function approve(projectId, id, userId) {
  const [row] = await sql`
    UPDATE investigations SET approved_by = ${userId}, approved_at = now()
    WHERE id = ${id} AND project_id = ${projectId} AND approved_at IS NULL AND fix ->> 'result' = 'better'
    RETURNING id`;
  return Boolean(row);
}
