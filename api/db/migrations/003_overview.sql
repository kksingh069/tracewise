-- Phase 4: the Overview dashboard.
--
-- Four stored functions, each answering ONE question about a project's traces
-- between two times. They group many rows, which is fastest inside the database.
--
--   overview_summary  → "How many calls, how many failed, how fast?"
--   overview_timeline → "How did that change over time?"  (one row per hour or day)
--   overview_models   → "Which models answered, and how many tokens did they use?"
--   overview_failures → "Which models failed, and why?"
--   overview_endpoints→ "Which features of my app (trace names) make the most calls?"
--
-- The API calls them like:  SELECT * FROM overview_summary(1, now() - interval '7 days', now());

-- 1. Totals -----------------------------------------------------------------
CREATE OR REPLACE FUNCTION overview_summary(p_project bigint, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (
  calls        int,
  successes    int,
  fallbacks    int,
  errors       int,
  avg_ms       int,
  p95_ms       int,      -- 95% of calls were faster than this
  tokens_in    bigint,
  tokens_out   bigint
)
LANGUAGE sql STABLE AS $$
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE status = 'success')::int,
    count(*) FILTER (WHERE status = 'fallback')::int,
    count(*) FILTER (WHERE status = 'error')::int,
    coalesce(round(avg(latency_ms)), 0)::int,
    coalesce(round(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)), 0)::int,
    coalesce(sum(tokens_in), 0)::bigint,
    coalesce(sum(tokens_out), 0)::bigint
  FROM traces
  WHERE project_id = p_project
    AND started_at >= p_from
    AND started_at <  p_to;
$$;

-- 2. Over time --------------------------------------------------------------
-- p_step is 'hour' or 'day'. p_tz is the viewer's time zone (e.g. 'Asia/Kolkata'),
-- so "a day" means their day, not London's.
-- generate_series makes one row for EVERY hour/day, so quiet periods show as 0
-- instead of disappearing from the chart.
CREATE OR REPLACE FUNCTION overview_timeline(
  p_project bigint, p_from timestamptz, p_to timestamptz, p_step text, p_tz text
)
RETURNS TABLE (
  bucket     timestamptz,   -- start of the hour/day
  calls      int,
  fallbacks  int,
  errors     int,
  p95_ms     int
)
LANGUAGE sql STABLE AS $$
  WITH buckets AS (
    SELECT generate_series(
      date_trunc(p_step, p_from AT TIME ZONE p_tz),
      date_trunc(p_step, (p_to - interval '1 microsecond') AT TIME ZONE p_tz),
      ('1 ' || p_step)::interval
    ) AS local_start
  ),
  rows AS (
    SELECT date_trunc(p_step, started_at AT TIME ZONE p_tz) AS local_start, status, latency_ms
    FROM traces
    WHERE project_id = p_project
      AND started_at >= p_from
      AND started_at <  p_to
  )
  SELECT
    b.local_start AT TIME ZONE p_tz,
    count(r.status)::int,
    count(*) FILTER (WHERE r.status = 'fallback')::int,
    count(*) FILTER (WHERE r.status = 'error')::int,
    coalesce(round(percentile_cont(0.95) WITHIN GROUP (ORDER BY r.latency_ms)), 0)::int
  FROM buckets b
  LEFT JOIN rows r ON r.local_start = b.local_start
  GROUP BY b.local_start
  ORDER BY b.local_start;
$$;

-- 3. By model ---------------------------------------------------------------
-- Counts the model that finally answered each call. Cost is worked out in
-- JavaScript (api/src/lib/pricing.js), because prices change and live in code.
CREATE OR REPLACE FUNCTION overview_models(p_project bigint, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (
  model       text,
  calls       int,
  avg_ms      int,
  tokens_in   bigint,
  tokens_out  bigint
)
LANGUAGE sql STABLE AS $$
  SELECT
    final_model,
    count(*)::int,
    round(avg(latency_ms))::int,
    coalesce(sum(tokens_in), 0)::bigint,
    coalesce(sum(tokens_out), 0)::bigint
  FROM traces
  WHERE project_id = p_project
    AND started_at >= p_from
    AND started_at <  p_to
    AND final_model IS NOT NULL
  GROUP BY final_model
  ORDER BY count(*) DESC;
$$;

-- 4. Failures ---------------------------------------------------------------
-- Looks inside the attempts: every time a model failed, grouped by model and reason.
-- "wasted_ms" is the time spent waiting on models that failed.
CREATE OR REPLACE FUNCTION overview_failures(p_project bigint, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (
  model       text,
  error_code  text,
  failures    int,
  wasted_ms   bigint
)
LANGUAGE sql STABLE AS $$
  SELECT
    a.model,
    coalesce(a.error_code, 'error'),
    count(*)::int,
    sum(a.latency_ms)::bigint
  FROM attempts a
  JOIN traces t ON t.id = a.trace_id
  WHERE t.project_id = p_project
    AND t.started_at >= p_from
    AND t.started_at <  p_to
    AND NOT a.ok
  GROUP BY a.model, coalesce(a.error_code, 'error')
  ORDER BY count(*) DESC
  LIMIT 10;
$$;

-- 5. By endpoint ------------------------------------------------------------
-- An "endpoint" is a trace name — one feature of your app, like "roadmap_draft".
CREATE OR REPLACE FUNCTION overview_endpoints(p_project bigint, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (
  name       text,
  calls      int,
  errors     int,
  fallbacks  int,
  p95_ms     int
)
LANGUAGE sql STABLE AS $$
  SELECT
    name,
    count(*)::int,
    count(*) FILTER (WHERE status = 'error')::int,
    count(*) FILTER (WHERE status = 'fallback')::int,
    round(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms))::int
  FROM traces
  WHERE project_id = p_project
    AND started_at >= p_from
    AND started_at <  p_to
  GROUP BY name
  ORDER BY count(*) DESC
  LIMIT 8;
$$;
