// SQL for the traces and attempts tables.
import { sql } from "../db.js";

// Saves a batch of traces and their attempts in ONE statement.
//
// How: the whole batch is sent as one JSON value. jsonb_to_recordset() turns it
// into rows inside Postgres. A "data-modifying CTE" (WITH ... INSERT ... RETURNING)
// inserts the traces, then inserts attempts only for traces that were really new.
// ON CONFLICT (id) DO NOTHING makes retries safe: the same trace sent twice is saved once.
export async function insertBatch(projectId, traces) {
  const rows = traces.map((t) => ({
    id: t.id,
    name: t.name,
    status: t.status,
    final_model: t.finalModel ?? null,
    prompt_version: t.promptVersion ?? null,
    input: t.input ?? null,
    output: t.output ?? null,
    error_message: t.error ?? null,
    tokens_in: t.tokensIn ?? null,
    tokens_out: t.tokensOut ?? null,
    latency_ms: t.latencyMs,
    user_ref: t.userRef ?? null,
    tags: t.tags ?? {},
    started_at: t.startedAt,
  }));
  const attempts = traces.flatMap((t) =>
    (t.attempts || []).map((a, i) => ({
      trace_id: t.id,
      position: i + 1,
      provider: a.provider,
      model: a.model,
      ok: a.ok,
      http_status: a.httpStatus ?? null,
      error_code: a.errorCode ?? null,
      latency_ms: a.latencyMs,
      tokens_in: a.tokensIn ?? null,
      tokens_out: a.tokensOut ?? null,
    })),
  );

  const [result] = await sql`
    WITH new_traces AS (
      INSERT INTO traces (id, project_id, name, status, final_model, prompt_version, input, output,
                          error_message, tokens_in, tokens_out, latency_ms, user_ref, tags, started_at)
      SELECT t.id, ${projectId}, t.name, t.status, t.final_model, t.prompt_version, t.input, t.output,
             t.error_message, t.tokens_in, t.tokens_out, t.latency_ms, t.user_ref, t.tags, t.started_at
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS t(
        id uuid, name text, status text, final_model text, prompt_version text, input jsonb, output jsonb,
        error_message text, tokens_in int, tokens_out int, latency_ms int, user_ref text, tags jsonb,
        started_at timestamptz)
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    ),
    new_attempts AS (
      INSERT INTO attempts (trace_id, position, provider, model, ok, http_status, error_code,
                            latency_ms, tokens_in, tokens_out)
      SELECT a.trace_id, a.position, a.provider, a.model, a.ok, a.http_status, a.error_code,
             a.latency_ms, a.tokens_in, a.tokens_out
      FROM jsonb_to_recordset(${JSON.stringify(attempts)}::jsonb) AS a(
        trace_id uuid, position smallint, provider text, model text, ok boolean, http_status smallint,
        error_code text, latency_ms int, tokens_in int, tokens_out int)
      JOIN new_traces n ON n.id = a.trace_id
      RETURNING 1
    )
    SELECT (SELECT count(*) FROM new_traces)::int AS accepted,
           (SELECT count(*) FROM new_attempts)::int AS attempts
  `;
  return { accepted: result.accepted, duplicates: traces.length - result.accepted, attempts: result.attempts };
}

// How many traces this project has saved since the start of this month (UTC).
export async function countThisMonth(projectId) {
  const [row] = await sql`
    SELECT count(*)::int AS n FROM traces
    WHERE project_id = ${projectId} AND created_at >= date_trunc('month', now())
  `;
  return row.n;
}

// Example traces from the old demo button carry the tag demo=true.
export async function countDemo(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM traces WHERE project_id = ${projectId} AND tags ->> 'demo' = 'true'`;
  return row.n;
}

export async function deleteDemo(projectId) {
  const rows = await sql`DELETE FROM traces WHERE project_id = ${projectId} AND tags ->> 'demo' = 'true' RETURNING id`;
  return rows.length;
}

export async function countForProject(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM traces WHERE project_id = ${projectId}`;
  return row.n;
}

// Counts per status, for the filter tabs on the Traces page.
// Counts for the status tabs, using every filter except status itself
// (so "Errors 3" means 3 errors among the traces your other filters show).
export async function statusCounts(projectId, filters = {}) {
  const { status: _ignored, ...rest } = toFilterJson(filters);
  const [row] = await sql`
    SELECT count(*)::int AS all,
           count(*) FILTER (WHERE status = 'success')::int  AS success,
           count(*) FILTER (WHERE status = 'fallback')::int AS fallback,
           count(*) FILTER (WHERE status = 'error')::int    AS error
    FROM filtered_traces(${projectId}, ${JSON.stringify(rest)}::jsonb)
  `;
  return row;
}

// Escapes % and _ so a search for "50%" matches the text "50%", not "50 then anything".
function likePattern(q) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// The website's filters → the JSON object filtered_traces() reads (see migration 006).
// Empty values are left out, which means "don't filter on this".
export function toFilterJson(f = {}) {
  const out = {};
  if (f.status && f.status !== "all") out.status = f.status;
  if (f.q) out.q = likePattern(f.q);
  for (const key of ["model", "user", "version", "name", "from", "to"]) if (f[key]) out[key] = f[key];
  if (f.minMs != null) out.minMs = f.minMs;
  if (f.tag) {
    const [k, ...v] = f.tag.split("=");
    out.tagKey = k.trim();
    out.tagValue = v.join("=").trim();
  }
  return out;
}

// One page of traces, newest first.
// Keyset pagination: "give me 50 older than (time, id) of the last row I saw".
// Unlike OFFSET, it stays fast on page 1,000 and never skips or repeats rows.
export async function listPage(projectId, filters = {}, { before = null, limit = 50 } = {}) {
  const beforeAt = before ? before.at : null;
  const beforeId = before ? before.id : null;
  const rows = await sql`
    SELECT t.id, t.name, t.status, t.final_model, t.prompt_version, t.latency_ms,
           t.tokens_in, t.tokens_out, t.started_at, t.user_ref, t.error_message, t.tags,
           (SELECT count(*) FROM attempts a WHERE a.trace_id = t.id)::int AS attempt_count
    FROM filtered_traces(${projectId}, ${JSON.stringify(toFilterJson(filters))}::jsonb) t
    WHERE (${beforeAt}::timestamptz IS NULL OR (t.started_at, t.id) < (${beforeAt}::timestamptz, ${beforeId}::uuid))
    ORDER BY t.started_at DESC, t.id DESC
    LIMIT ${limit + 1}
  `;
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor = hasMore && last ? `${new Date(last.started_at).toISOString()}|${last.id}` : null;
  return { traces: page, nextCursor };
}

// Choices for the filter menus: which models, versions and names this project has.
export async function facets(projectId) {
  const [row] = await sql`
    SELECT
      coalesce((SELECT array_agg(m ORDER BY m) FROM (SELECT DISTINCT final_model AS m FROM traces WHERE project_id = ${projectId} AND final_model IS NOT NULL LIMIT 50) x), '{}') AS models,
      coalesce((SELECT array_agg(v ORDER BY v) FROM (SELECT DISTINCT prompt_version AS v FROM traces WHERE project_id = ${projectId} AND prompt_version IS NOT NULL LIMIT 50) x), '{}') AS versions,
      coalesce((SELECT array_agg(n ORDER BY n) FROM (SELECT DISTINCT name AS n FROM traces WHERE project_id = ${projectId} LIMIT 50) x), '{}') AS names
  `;
  return row;
}

// One trace with every attempt, in the order they were tried.
export async function findWithAttempts(projectId, traceId) {
  const [trace] = await sql`
    SELECT id, name, status, final_model, prompt_version, input, output, error_message,
           tokens_in, tokens_out, latency_ms, user_ref, tags, started_at, created_at
    FROM traces WHERE id = ${traceId} AND project_id = ${projectId}
  `;
  if (!trace) return null;
  const attempts = await sql`
    SELECT position, provider, model, ok, http_status, error_code, latency_ms, tokens_in, tokens_out
    FROM attempts WHERE trace_id = ${traceId} ORDER BY position
  `;
  return { ...trace, attempts };
}
