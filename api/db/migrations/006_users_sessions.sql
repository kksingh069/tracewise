-- Phase 7: users and sessions.
--
-- "Users" are the people using YOUR app (Career OS's users), not Tracewise members.
-- Your app tells us who made each call with user_ref (e.g. "usr_170"), through the SDK's span.setUser().

-- Finding one user's calls quickly.
CREATE INDEX traces_user_idx ON traces (project_id, user_ref, started_at DESC) WHERE user_ref IS NOT NULL;

-- 1. One row per user ------------------------------------------------------------
-- Calls, failures, speed, tokens, first/last seen, and tokens per model (so the API
-- can work out each user's cost with its price list).
CREATE OR REPLACE FUNCTION project_users(
  p_project bigint, p_from timestamptz, p_to timestamptz, p_search text DEFAULT NULL, p_limit int DEFAULT 100
)
RETURNS TABLE (
  user_ref    text,
  calls       int,
  errors      int,
  fallbacks   int,
  p95_ms      int,
  tokens_in   bigint,
  tokens_out  bigint,
  first_seen  timestamptz,
  last_seen   timestamptz,
  models      jsonb      -- [{ "model": "gemini-3.8-flash", "tokensIn": 1200, "tokensOut": 600 }, …]
)
LANGUAGE sql STABLE AS $$
  WITH mine AS (
    SELECT * FROM traces
    WHERE project_id = p_project
      AND started_at >= p_from AND started_at < p_to
      AND user_ref IS NOT NULL
      AND (p_search IS NULL OR user_ref ILIKE p_search)
  ),
  per_model AS (
    SELECT user_ref, final_model, coalesce(sum(tokens_in), 0) AS tin, coalesce(sum(tokens_out), 0) AS tout
    FROM mine WHERE final_model IS NOT NULL
    GROUP BY user_ref, final_model
  )
  SELECT
    m.user_ref,
    count(*)::int,
    count(*) FILTER (WHERE m.status = 'error')::int,
    count(*) FILTER (WHERE m.status = 'fallback')::int,
    round(percentile_cont(0.95) WITHIN GROUP (ORDER BY m.latency_ms))::int,
    coalesce(sum(m.tokens_in), 0)::bigint,
    coalesce(sum(m.tokens_out), 0)::bigint,
    min(m.started_at),
    max(m.started_at),
    coalesce(
      (SELECT jsonb_agg(jsonb_build_object('model', pm.final_model, 'tokensIn', pm.tin, 'tokensOut', pm.tout))
       FROM per_model pm WHERE pm.user_ref = m.user_ref),
      '[]'::jsonb)
  FROM mine m
  GROUP BY m.user_ref
  ORDER BY count(*) DESC, max(m.started_at) DESC
  LIMIT p_limit;
$$;

-- 2. One user's sessions --------------------------------------------------------
-- A "session" is a burst of activity. Calls are sorted by time; whenever the gap since
-- the previous call is longer than p_gap_minutes (30 by default), a new session starts.
--
--   lag(started_at)          → the time of the previous call
--   is_start = 1 / 0         → does this call start a new session?
--   sum(is_start) OVER (…)   → a running count = the session number
CREATE OR REPLACE FUNCTION user_sessions(
  p_project bigint, p_user text, p_from timestamptz, p_to timestamptz, p_gap_minutes int DEFAULT 30
)
RETURNS TABLE (
  session_no  int,
  started_at  timestamptz,
  ended_at    timestamptz,
  calls       int,
  errors      int,
  fallbacks   int,
  tokens_in   bigint,
  tokens_out  bigint,
  names       text[]     -- which features were used, e.g. {roadmap_draft, task_split}
)
LANGUAGE sql STABLE AS $$
  WITH ordered AS (
    SELECT t.*,
           CASE
             WHEN lag(t.started_at) OVER w IS NULL THEN 1
             WHEN t.started_at - lag(t.started_at) OVER w > make_interval(mins => p_gap_minutes) THEN 1
             ELSE 0
           END AS is_start
    FROM traces t
    WHERE t.project_id = p_project AND t.user_ref = p_user
      AND t.started_at >= p_from AND t.started_at < p_to
    WINDOW w AS (ORDER BY t.started_at, t.id)
  ),
  numbered AS (
    SELECT *, sum(is_start) OVER (ORDER BY started_at, id) AS s FROM ordered
  )
  SELECT
    s::int,
    min(started_at),
    max(started_at + latency_ms * interval '1 millisecond'),
    count(*)::int,
    count(*) FILTER (WHERE status = 'error')::int,
    count(*) FILTER (WHERE status = 'fallback')::int,
    coalesce(sum(tokens_in), 0)::bigint,
    coalesce(sum(tokens_out), 0)::bigint,
    array_agg(DISTINCT name ORDER BY name)
  FROM numbered
  GROUP BY s
  ORDER BY s DESC;
$$;

-- 3. Trace filters, written once --------------------------------------------------
-- The Traces list, its counts and the CSV export all filter the same way, so the
-- rules live here and they all call this. `f` is a JSON object; a missing key means
-- "don't filter on this":
--   { "status": "error", "model": "gemini-3.8-flash", "user": "usr_170",
--     "version": "planner v2", "name": "roadmap_draft", "tagKey": "plan", "tagValue": "pro",
--     "minMs": 3000, "from": "2026-12-01T00:00:00Z", "to": "2026-12-24T00:00:00Z",
--     "q": "%draft%" }
-- Postgres copies a simple SQL function like this into the query that calls it
-- ("inlining"), so the indexes on traces still get used.
CREATE OR REPLACE FUNCTION filtered_traces(p_project bigint, f jsonb)
RETURNS SETOF traces
LANGUAGE sql STABLE AS $$
  SELECT t.* FROM traces t
  WHERE t.project_id = p_project
    AND (f->>'status'  IS NULL OR t.status = f->>'status')
    AND (f->>'model'   IS NULL OR t.final_model = f->>'model')
    AND (f->>'user'    IS NULL OR t.user_ref = f->>'user')
    AND (f->>'version' IS NULL OR t.prompt_version = f->>'version')
    AND (f->>'name'    IS NULL OR t.name = f->>'name')
    AND (f->>'tagKey'  IS NULL OR t.tags ->> (f->>'tagKey') = f->>'tagValue')
    AND (f->>'minMs'   IS NULL OR t.latency_ms >= (f->>'minMs')::int)
    AND (f->>'from'    IS NULL OR t.started_at >= (f->>'from')::timestamptz)
    AND (f->>'to'      IS NULL OR t.started_at <  (f->>'to')::timestamptz)
    AND (f->>'q'       IS NULL
         OR t.name ILIKE f->>'q' OR t.final_model ILIKE f->>'q'
         OR t.user_ref ILIKE f->>'q' OR t.id::text ILIKE f->>'q');
$$;
