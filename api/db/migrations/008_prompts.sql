-- Phase 9: prompt versions, the Prompt Lab, evals, and data retention.
--
--   prompt_versions()     → "How does each prompt version of each feature perform?"
--   lab_runs              → every Prompt Lab check: the prompt, and what came back
--   eval_sets             → a saved test: prompt templates (v1, v2), test inputs, pass rules
--   eval_runs             → each time a test was run, with every answer and score
--   delete_expired_traces → the daily cleanup that keeps traces only as long as a project chose

-- 1. Prompt versions ----------------------------------------------------------
-- One row per (feature, prompt version) since p_from. Traces with no version are
-- grouped as NULL. `models` lists which models answered and their tokens, so the
-- API can work out the cost with its price list.
CREATE OR REPLACE FUNCTION prompt_versions(p_project bigint, p_from timestamptz)
RETURNS TABLE (
  name        text,
  version     text,
  calls       int,
  errors      int,
  fallbacks   int,
  p50_ms      int,
  p95_ms      int,
  avg_in      int,      -- average tokens in per call
  avg_out     int,      -- average tokens out per call
  first_seen  timestamptz,
  last_seen   timestamptz,
  models      jsonb     -- [{ "model": "...", "calls": 3, "tokens_in": 900, "tokens_out": 300 }]
)
LANGUAGE sql STABLE AS $$
  WITH t AS (
    SELECT * FROM traces WHERE project_id = p_project AND started_at >= p_from
  ),
  per_model AS (
    SELECT t.name, t.prompt_version, t.final_model,
           count(*)::int AS calls,
           coalesce(sum(t.tokens_in), 0)::bigint AS tokens_in,
           coalesce(sum(t.tokens_out), 0)::bigint AS tokens_out
    FROM t
    WHERE t.final_model IS NOT NULL
    GROUP BY 1, 2, 3
  )
  SELECT
    t.name,
    t.prompt_version,
    count(*)::int,
    count(*) FILTER (WHERE t.status = 'error')::int,
    count(*) FILTER (WHERE t.status = 'fallback')::int,
    round(percentile_cont(0.5)  WITHIN GROUP (ORDER BY t.latency_ms))::int,
    round(percentile_cont(0.95) WITHIN GROUP (ORDER BY t.latency_ms))::int,
    coalesce(round(avg(t.tokens_in)), 0)::int,
    coalesce(round(avg(t.tokens_out)), 0)::int,
    min(t.started_at),
    max(t.started_at),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('model', m.final_model, 'calls', m.calls,
                                          'tokens_in', m.tokens_in, 'tokens_out', m.tokens_out)
                       ORDER BY m.calls DESC)
      FROM per_model m
      WHERE m.name = t.name AND m.prompt_version IS NOT DISTINCT FROM t.prompt_version
    ), '[]'::jsonb)
  FROM t
  GROUP BY t.name, t.prompt_version
  ORDER BY t.name, max(t.started_at) DESC;
$$;

-- 2. Prompt Lab history ---------------------------------------------------------
CREATE TABLE lab_runs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  prompt      text   NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 8000),
  tested      boolean NOT NULL,              -- did we actually run it on the models?
  result      jsonb  NOT NULL,               -- token counts, shorter prompt, answers, scores, pick
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lab_runs_project_idx ON lab_runs (project_id, created_at DESC);

-- 3. Evals ----------------------------------------------------------------------
-- A saved test. `variants` are 1–2 prompt templates with {{input}} in them, e.g.
--   [{ "label": "v1", "template": "Summarise: {{input}}" }, { "label": "v2", ... }]
-- `cases` are the test inputs, `checks` the pass rules applied to every answer, e.g.
--   [{ "type": "contains", "value": "steps" }, { "type": "max_words", "value": 120 }]
CREATE TABLE eval_sets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        text   NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  variants    jsonb  NOT NULL,
  cases       jsonb  NOT NULL,
  checks      jsonb  NOT NULL DEFAULT '[]'::jsonb,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX eval_sets_project_idx ON eval_sets (project_id, updated_at DESC);

CREATE TABLE eval_runs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  set_id      bigint NOT NULL REFERENCES eval_sets(id) ON DELETE CASCADE,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  models      text[] NOT NULL,
  summary     jsonb  NOT NULL,               -- one row per (variant, model): pass rate, tokens, time
  results     jsonb  NOT NULL,               -- every answer and which checks it passed
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX eval_runs_set_idx ON eval_runs (set_id, created_at DESC);
CREATE INDEX eval_runs_project_idx ON eval_runs (project_id, created_at DESC);

-- 4. Retention ------------------------------------------------------------------
-- projects.retention_days (7, 30 or 90) already exists from 001. This deletes
-- traces older than that, up to p_limit at a time so one run never takes too long.
-- Attempts go with them (ON DELETE CASCADE). Returns how many traces were deleted.
CREATE OR REPLACE FUNCTION delete_expired_traces(p_limit int DEFAULT 20000)
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  deleted int;
BEGIN
  WITH doomed AS (
    SELECT t.id
    FROM traces t
    JOIN projects p ON p.id = t.project_id
    WHERE t.started_at < now() - make_interval(days => p.retention_days)
    LIMIT p_limit
  )
  DELETE FROM traces WHERE id IN (SELECT id FROM doomed);
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

-- Lab and eval history follow the same rule as traces, so prompts don't pile up.
CREATE OR REPLACE FUNCTION delete_expired_history()
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  a int;
  b int;
BEGIN
  DELETE FROM lab_runs l USING projects p
  WHERE p.id = l.project_id AND l.created_at < now() - make_interval(days => p.retention_days);
  GET DIAGNOSTICS a = ROW_COUNT;
  DELETE FROM eval_runs r USING projects p
  WHERE p.id = r.project_id AND r.created_at < now() - make_interval(days => p.retention_days);
  GET DIAGNOSTICS b = ROW_COUNT;
  RETURN a + b;
END;
$$;
